// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721Enumerable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {EnumerableSet} from "@openzeppelin/contracts/utils/structs/EnumerableSet.sol";

/// @dev The part of USDC (FiatTokenV2_2) that takes a payment from a signature (EIP-3009, bytes signature).
interface IERC3009 {
    function receiveWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, bytes calldata signature) external;
}

/**
 * @title Ledger Chat Gifts
 * @notice Gifts people send each other in Ledger Chat, paid in USDC. It has had no external audit (docs/gifts/README.md).
 *
 * - A gift is a model on a backdrop with a symbol. Its number IS that combination, so there are never two alike.
 * - Nothing is left to chance: whoever gives it chooses it and sees it before paying.
 * - Prices and quantities of a series are fixed when it opens. Issuing can be stopped for good, never enlarged.
 * - Its whole life is here: who gave it, everyone who has had it, when, and what was paid each time.
 * - Whoever gives, passes on, sells or buys only signs. Anyone can send the transaction, and cannot change any of it.
 * - The owner of this contract can stop new gifts and sales. It cannot move, freeze or burn anyone's gift.
 * - The contract never keeps money: every payment leaves in the same transaction.
 */
contract LedgerChatGifts is ERC721Enumerable, Ownable2Step, Pausable, EIP712 {
    using SafeERC20 for IERC20;
    using EnumerableSet for EnumerableSet.UintSet;

    struct ModelInput { uint56 price; uint32 cap; }
    struct Model { uint56 price; uint32 cap; uint32 issued; }
    struct Series { uint16 models; uint16 backdrops; uint16 symbols; bool closed; uint32 cap; uint32 issued; }
    /// @dev One slot: who gave it first, its place in the series, and how many signed acts and changes of hands it has had.
    struct Born { address giver; uint32 serial; uint32 turn; }
    /// @dev One slot for each time it reached somebody: who, when, and what was paid (0 if it was passed on for nothing).
    struct Hand { address who; uint40 at; uint56 paid; }
    /// @dev What a wallet or a card needs to show a gift, in one call.
    struct GiftView {
        address owner; address giver; uint32 serial; uint32 turn; uint32 hands; uint56 salePrice;
        uint56 price; uint32 modelCap; uint32 modelIssued; uint32 seriesCap; uint32 seriesIssued; bool closed;
    }

    /// @notice What the platform keeps of a sale between people: 2%. It cannot be changed.
    uint256 public constant SALE_FEE_BPS = 200;

    bytes32 public constant GIVE = keccak256("LedgerChatGifts.give");
    bytes32 public constant BUY = keccak256("LedgerChatGifts.buy");
    bytes32 public constant PASS_ON_TYPEHASH = keccak256("PassOn(uint256 id,address to,uint32 turn,uint256 deadline)");
    bytes32 public constant SET_PRICE_TYPEHASH = keccak256("SetPrice(uint256 id,uint56 price,uint32 turn,uint256 deadline)");

    IERC20 public immutable usdc;
    address public treasury;
    uint16 public seriesCount;
    /// @notice Sales between people start closed (docs/gifts/README.md says what has to happen first).
    bool public salesOpen;
    bool public baseURIFrozen;
    string private _base;

    mapping(uint256 series => Series) public seriesOf;
    mapping(uint256 series => mapping(uint256 model => Model)) public modelOf;
    mapping(uint256 id => Born) private _born;
    mapping(uint256 id => Hand[]) private _hands;
    /// @notice What its owner asks for it, or 0 if it is not for sale.
    mapping(uint256 id => uint56) public salePriceOf;
    EnumerableSet.UintSet private _forSale;
    /// @notice USDC paid for new gifts, and between people, since the beginning.
    uint128 public paidForGifts;
    uint128 public paidBetweenPeople;

    event SeriesOpened(uint256 indexed series, uint16 models, uint16 backdrops, uint16 symbols, uint32 cap);
    event SeriesClosed(uint256 indexed series, uint32 issued);
    event Given(uint256 indexed id, address indexed from, address indexed to, uint32 serial, uint56 price);
    event Priced(uint256 indexed id, address indexed owner, uint56 price);
    event Sold(uint256 indexed id, address indexed seller, address indexed to, address payer, uint56 price, uint256 fee);
    event TreasuryChanged(address treasury);
    event SalesOpened(bool open);
    event BaseURIChanged(string uri, bool frozen);

    error NoSuchGift();
    error SoldOut();
    error Taken();
    error Closed();
    error BadSeries();
    error BadSignature();
    error Expired();
    error NotForSale();
    error ZeroAddress();
    error Frozen();

    constructor(IERC20 usdc_, address owner_, address treasury_, string memory base_)
        ERC721("Ledger Chat Gifts", "LCGIFT") Ownable(owner_) EIP712("Ledger Chat Gifts", "1")
    {
        if (address(usdc_) == address(0) || treasury_ == address(0)) revert ZeroAddress();
        usdc = usdc_;
        treasury = treasury_;
        _base = base_;
    }

    /* ─────────────── Giving ─────────────── */

    /// @notice Gives a gift paid with an approval of USDC.
    function give(uint256 id, address to) external whenNotPaused returns (uint32 serial) {
        uint56 price;
        (serial, price) = _issue(id, msg.sender, to);
        usdc.safeTransferFrom(msg.sender, treasury, price);
    }

    /**
     * @notice Gives a gift paid with a signature of `payer`. Anyone can send it: the gift, who gets it and the price
     *         are inside what was signed (the nonce of the payment is the hash of the gift and its receiver).
     */
    function giveWithAuthorization(uint256 id, address to, address payer, bytes32 salt, uint256 validBefore, bytes calldata signature)
        external whenNotPaused returns (uint32 serial)
    {
        uint56 price;
        (serial, price) = _issue(id, payer, to);
        _collect(payer, price, validBefore, giveNonce(id, to, salt), signature);
        usdc.safeTransfer(treasury, price);
    }

    function _issue(uint256 id, address from, address to) private returns (uint32 serial, uint56 price) {
        (uint256 s, uint256 m, uint256 b, uint256 y) = _split(id);
        Series storage series = seriesOf[s];
        if (m >= series.models || b >= series.backdrops || y >= series.symbols) revert NoSuchGift();
        if (series.closed) revert Closed();
        if (_ownerOf(id) != address(0)) revert Taken();
        Model storage model = modelOf[s][m];
        if (model.issued == model.cap) revert SoldOut();
        model.issued++;
        serial = ++series.issued;
        price = model.price;
        paidForGifts += price;
        _born[id] = Born(from, serial, 0);
        emit Given(id, from, to, serial, price);
        // Not _safeMint: no code of the receiver runs here.
        _mint(to, id);
        _hands[id][0].paid = price;
    }

    function _collect(address from, uint256 value, uint256 validBefore, bytes32 nonce, bytes calldata signature) private {
        IERC3009(address(usdc)).receiveWithAuthorization(from, address(this), value, 0, validBefore, nonce, signature);
    }

    /* ─────────────── Passing on and selling ─────────────── */

    /// @notice Passes a gift on with a signature of its owner, so an account without ETH can do it too.
    function passOn(uint256 id, address to, uint256 deadline, bytes calldata signature) external {
        if (block.timestamp > deadline) revert Expired();
        address from = ownerOf(id);
        _check(from, keccak256(abi.encode(PASS_ON_TYPEHASH, id, to, _born[id].turn, deadline)), signature);
        _transfer(from, to, id);
    }

    /// @notice Puts a gift on sale, changes what is asked for it or, with 0, takes it off. Its owner signs it.
    function setPrice(uint256 id, uint56 price, uint256 deadline, bytes calldata signature) external {
        if (block.timestamp > deadline) revert Expired();
        if (price != 0 && !salesOpen) revert Closed();
        address owner_ = ownerOf(id);
        // The turn goes up, so this signature, and any before it, cannot be used again.
        _check(owner_, keccak256(abi.encode(SET_PRICE_TYPEHASH, id, price, _born[id].turn++, deadline)), signature);
        salePriceOf[id] = price;
        bool changed = price != 0 ? _forSale.add(id) : _forSale.remove(id);
        if (price == 0 && !changed) revert NotForSale();
        emit Priced(id, owner_, price);
    }

    /**
     * @notice Buys a gift at the price its owner asks. `payer` signs the payment and the gift goes to `to`, who can be
     *         somebody else. If the price or the owner changes on the way, the signature is worth nothing.
     */
    function buyWithAuthorization(uint256 id, address to, address payer, bytes32 salt, uint256 validBefore, bytes calldata signature) external whenNotPaused {
        if (!salesOpen) revert Closed();
        uint56 price = salePriceOf[id];
        if (price == 0) revert NotForSale();
        address seller = ownerOf(id);
        bytes32 nonce = buyNonce(id, to, seller, _born[id].turn, salt);
        uint256 fee = (uint256(price) * SALE_FEE_BPS) / 10_000;
        paidBetweenPeople += price;
        emit Sold(id, seller, to, payer, price, fee);
        _transfer(seller, to, id);
        _hands[id][_hands[id].length - 1].paid = price;
        _collect(payer, price, validBefore, nonce, signature);
        usdc.safeTransfer(seller, price - fee);
        if (fee != 0) usdc.safeTransfer(treasury, fee);
    }

    function _check(address signer, bytes32 structHash, bytes calldata signature) private view {
        if (!SignatureChecker.isValidSignatureNow(signer, _hashTypedDataV4(structHash), signature)) revert BadSignature();
    }

    /* ─────────────── Reading ─────────────── */

    function giveNonce(uint256 id, address to, bytes32 salt) public pure returns (bytes32) {
        return keccak256(abi.encode(GIVE, id, to, salt));
    }

    function buyNonce(uint256 id, address to, address seller, uint32 turn, bytes32 salt) public pure returns (bytes32) {
        return keccak256(abi.encode(BUY, id, to, seller, turn, salt));
    }

    /// @notice Everything a card shows about these gifts, given or not. The owner is zero while nobody has it.
    function look(uint256[] calldata ids) external view returns (GiftView[] memory out) {
        out = new GiftView[](ids.length);
        for (uint256 i = 0; i < ids.length; i++) {
            uint256 id = ids[i];
            (uint256 s, uint256 m, , ) = _split(id);
            Model storage model = modelOf[s][m];
            Series storage series = seriesOf[s];
            Born storage born = _born[id];
            GiftView memory v = out[i];
            (v.owner, v.giver, v.serial, v.turn) = (_ownerOf(id), born.giver, born.serial, born.turn);
            (v.hands, v.salePrice, v.price) = (uint32(_hands[id].length), salePriceOf[id], model.price);
            (v.modelCap, v.modelIssued, v.seriesCap, v.seriesIssued, v.closed) = (model.cap, model.issued, series.cap, series.issued, series.closed);
        }
    }

    /// @notice Everyone who has had a gift, from the first, a page at a time.
    function history(uint256 id, uint256 from, uint256 count) external view returns (Hand[] memory page, uint256 total) {
        Hand[] storage all = _hands[id];
        total = all.length;
        if (from >= total) return (new Hand[](0), total);
        uint256 n = total - from < count ? total - from : count;
        page = new Hand[](n);
        for (uint256 i = 0; i < n; i++) page[i] = all[from + i];
    }

    /// @notice The gifts on sale, a page at a time. The order changes when one is sold.
    function forSale(uint256 from, uint256 count) external view returns (uint256[] memory ids, uint256 total) {
        total = _forSale.length();
        if (from >= total) return (new uint256[](0), total);
        uint256 n = total - from < count ? total - from : count;
        ids = new uint256[](n);
        for (uint256 i = 0; i < n; i++) ids[i] = _forSale.at(from + i);
    }

    /// @notice The gifts of an account, a page at a time.
    function giftsOf(address owner_, uint256 from, uint256 count) external view returns (uint256[] memory ids, uint256 total) {
        total = balanceOf(owner_);
        if (from >= total) return (new uint256[](0), total);
        uint256 n = total - from < count ? total - from : count;
        ids = new uint256[](n);
        for (uint256 i = 0; i < n; i++) ids[i] = tokenOfOwnerByIndex(owner_, from + i);
    }

    /// @dev series, model, backdrop and symbol, 16 bits each. A number with anything above them is no gift.
    function _split(uint256 id) private pure returns (uint256 s, uint256 m, uint256 b, uint256 y) {
        if (id >> 64 != 0) revert NoSuchGift();
        return (id >> 48, (id >> 32) & 0xffff, (id >> 16) & 0xffff, id & 0xffff);
    }

    function _baseURI() internal view override returns (string memory) { return _base; }

    /* ─────────────── The owner of the contract ─────────────── */

    /// @notice Opens a series. Its prices and quantities can never change afterwards.
    function openSeries(uint16 backdrops, uint16 symbols, ModelInput[] calldata models) external onlyOwner returns (uint16 series) {
        if (models.length == 0 || models.length > type(uint16).max || backdrops == 0 || symbols == 0) revert BadSeries();
        series = ++seriesCount;
        uint256 combinations = uint256(backdrops) * symbols;
        uint256 cap;
        for (uint256 i = 0; i < models.length; i++) {
            if (models[i].price == 0 || models[i].cap == 0 || models[i].cap > combinations) revert BadSeries();
            modelOf[series][i] = Model(models[i].price, models[i].cap, 0);
            cap += models[i].cap;
        }
        if (cap > type(uint32).max) revert BadSeries();
        seriesOf[series] = Series(uint16(models.length), backdrops, symbols, false, uint32(cap), 0);
        emit SeriesOpened(series, uint16(models.length), backdrops, symbols, uint32(cap));
    }

    /// @notice Stops issuing a series, for good.
    function closeSeries(uint16 series) external onlyOwner {
        Series storage s = seriesOf[series];
        if (s.models == 0 || s.closed) revert BadSeries();
        s.closed = true;
        emit SeriesClosed(series, s.issued);
    }

    function setSalesOpen(bool open) external onlyOwner { salesOpen = open; emit SalesOpened(open); }

    function setTreasury(address treasury_) external onlyOwner {
        if (treasury_ == address(0)) revert ZeroAddress();
        treasury = treasury_;
        emit TreasuryChanged(treasury_);
    }

    function setBaseURI(string calldata uri, bool freeze) external onlyOwner {
        if (baseURIFrozen) revert Frozen();
        _base = uri;
        baseURIFrozen = freeze;
        emit BaseURIChanged(uri, freeze);
    }

    /// @notice Stops new gifts and sales. Whoever has a gift can always pass it on.
    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    function _update(address to, uint256 id, address auth) internal override returns (address from) {
        from = super._update(to, id, auth);
        _hands[id].push(Hand(to, uint40(block.timestamp), 0));
        if (from == address(0)) return from;
        _born[id].turn++;
        if (_forSale.remove(id)) delete salePriceOf[id];
    }
}
