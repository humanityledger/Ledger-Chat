// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {LedgerChatGifts} from "../../contracts/gifts/LedgerChatGifts.sol";
import {MockUSDC3009} from "../../contracts/mocks/MockUSDC3009.sol";

/// Random people give, pass on, sell, buy and repeat old signatures, and the owner of the contract does all it can do. A copy of who
/// should have what is kept outside the contract; the invariants compare both (26 Dec 2026).
contract GiftsHandler is Test {
    LedgerChatGifts public immutable gifts;
    MockUSDC3009 public immutable usdc;
    address public immutable boss;
    uint16 public constant BACKDROPS = 3;
    uint16 public constant SYMBOLS = 3;
    uint256[4] internal keys = [uint256(0xA11CE), 0xB0B, 0xCA401, 0xDA7E];
    address[2] public treasuries = [address(0x7EA5), address(0x7EA6)];

    mapping(uint256 id => address) public ownerCopy;
    mapping(uint256 id => uint56) public priceCopy;
    uint256[] public ids;
    uint256 public fees;
    uint256 public toSellers;
    uint256 public unexpected; // what should have been refused and was not
    uint256 public denied; // what should have gone through and did not

    struct Order { uint8 kind; uint256 id; address to; uint56 price; uint256 deadline; bytes32 salt; address payer; bytes sig; }
    Order[] internal used;

    constructor(LedgerChatGifts g, MockUSDC3009 u, address b) {
        (gifts, usdc, boss) = (g, u, b);
        for (uint256 i; i < keys.length; ++i) usdc.mint(vm.addr(keys[i]), 1_000_000e6);
    }

    function count() external view returns (uint256) { return ids.length; }
    function person(uint256 i) public view returns (address) { return vm.addr(keys[i % keys.length]); }
    function people() external pure returns (uint256) { return 4; }
    function keyOf(address who) internal view returns (uint256) {
        for (uint256 i; i < keys.length; ++i) if (vm.addr(keys[i]) == who) return keys[i];
        return 0;
    }

    function _sign(uint256 key, bytes32 domain, bytes32 structHash) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, keccak256(abi.encodePacked("\x19\x01", domain, structHash)));
        return abi.encodePacked(r, s, v);
    }
    function _domain(string memory name, string memory version, address where) internal view returns (bytes32) {
        return keccak256(abi.encode(keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"), keccak256(bytes(name)), keccak256(bytes(version)), block.chainid, where));
    }
    function _pay(uint256 key, uint256 value, uint256 validBefore, bytes32 nonce) internal view returns (bytes memory) {
        return _sign(key, _domain("USD Coin", "2", address(usdc)), keccak256(abi.encode(
            keccak256("ReceiveWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)"),
            vm.addr(key), address(gifts), value, uint256(0), validBefore, nonce)));
    }
    function _order(uint256 key, bytes32 structHash) internal view returns (bytes memory) {
        return _sign(key, _domain("Ledger Chat Gifts", "1", address(gifts)), structHash);
    }
    function _some(uint256 seed) internal view returns (uint256 id, bool any) {
        if (ids.length == 0) return (0, false);
        return (ids[seed % ids.length], true);
    }
    function _turn(uint256 id) internal view returns (uint32) {
        uint256[] memory one = new uint256[](1);
        one[0] = id;
        return gifts.look(one)[0].turn;
    }

    /* ── what people do ── */

    function give(uint256 who, uint256 to, uint8 model, uint8 backdrop, uint8 symbol, bytes32 salt, bool approved) external {
        // One past the end of each on purpose: those have to be refused.
        uint256 id = (uint256(1) << 48) | (uint256(model % 3) << 32) | (uint256(backdrop % (BACKDROPS + 1)) << 16) | (symbol % (SYMBOLS + 1));
        bool fits = model % 3 < 2 && backdrop % (BACKDROPS + 1) < BACKDROPS && symbol % (SYMBOLS + 1) < SYMBOLS;
        fits = fits && ownerCopy[id] == address(0) && !gifts.paused();
        if (approved) _giveApproved(id, person(who), person(to), fits);
        else _giveSigned(id, keys[who % keys.length], person(to), salt, fits);
    }
    function _priceOf(uint256 id) internal view returns (uint56 price) { (price,,) = gifts.modelOf(1, (id >> 32) & 0xffff); }
    function _giveApproved(uint256 id, address giver, address receiver, bool fits) internal {
        vm.startPrank(giver);
        usdc.approve(address(gifts), _priceOf(id));
        try gifts.give(id, receiver) { _given(id, receiver, fits); } catch { _refused(id, fits); }
        usdc.approve(address(gifts), 0);
        vm.stopPrank();
    }
    function _giveSigned(uint256 id, uint256 key, address receiver, bytes32 salt, bool fits) internal {
        uint256 until = block.timestamp + 1 hours;
        bytes memory sig = _pay(key, _priceOf(id), until, gifts.giveNonce(id, receiver, salt));
        try gifts.giveWithAuthorization(id, receiver, vm.addr(key), salt, until, sig) {
            _given(id, receiver, fits);
            used.push(Order(0, id, receiver, _priceOf(id), until, salt, vm.addr(key), sig));
        } catch { _refused(id, fits); }
    }
    function _refused(uint256 id, bool fits) internal {
        (, uint32 cap, uint32 issued) = gifts.modelOf(1, (id >> 32) & 0xffff);
        if (fits && issued < cap) denied++;
    }
    function _given(uint256 id, address receiver, bool fits) internal {
        if (!fits) unexpected++;
        ids.push(id);
        ownerCopy[id] = receiver;
    }

    function passOn(uint256 seed, uint256 to) external {
        (uint256 id, bool any) = _some(seed);
        if (!any) return;
        address receiver = person(to);
        uint256 until = block.timestamp + 1 hours;
        bytes memory sig = _order(keyOf(ownerCopy[id]), keccak256(abi.encode(gifts.PASS_ON_TYPEHASH(), id, receiver, _turn(id), until)));
        // Whoever has a gift can always pass it on, paused or not.
        try gifts.passOn(id, receiver, until, sig) {} catch { denied++; return; }
        (ownerCopy[id], priceCopy[id]) = (receiver, 0);
        used.push(Order(1, id, receiver, 0, until, 0, address(0), sig));
    }

    function plainTransfer(uint256 seed, uint256 who, uint256 to) external {
        (uint256 id, bool any) = _some(seed);
        if (!any) return;
        address from = ownerCopy[id];
        vm.prank(person(who));
        try gifts.transferFrom(from, person(to), id) {
            if (person(who) != from) unexpected++;
            (ownerCopy[id], priceCopy[id]) = (person(to), 0);
        } catch { if (person(who) == from) denied++; }
    }

    function setPrice(uint256 seed, uint56 price) external {
        (uint256 id, bool any) = _some(seed);
        if (!any) return;
        price = uint56(bound(price, 0, 500e6));
        uint256 until = block.timestamp + 1 hours;
        bytes memory sig = _order(keyOf(ownerCopy[id]), keccak256(abi.encode(gifts.SET_PRICE_TYPEHASH(), id, price, _turn(id), until)));
        try gifts.setPrice(id, price, until, sig) {
            if (price != 0 && !gifts.salesOpen()) unexpected++;
            priceCopy[id] = price;
            used.push(Order(2, id, address(0), price, until, 0, address(0), sig));
        } catch { if (price != 0 ? gifts.salesOpen() : priceCopy[id] != 0) denied++; }
    }

    function buy(uint256 seed, uint256 who, uint256 to, bytes32 salt, uint56 signedPrice, bool honest) external {
        (uint256 id, bool any) = _some(seed);
        if (any) _buy(id, keys[who % keys.length], person(to), salt, honest ? priceCopy[id] : uint56(bound(signedPrice, 0, 500e6)));
    }
    function _buy(uint256 id, uint256 key, address receiver, bytes32 salt, uint56 value) internal {
        uint256 until = block.timestamp + 1 hours;
        bytes memory sig = _pay(key, value, until, _buyNonce(id, receiver, salt));
        uint256 before = usdc.balanceOf(ownerCopy[id]);
        try gifts.buyWithAuthorization(id, receiver, vm.addr(key), salt, until, sig) {
            _bought(id, vm.addr(key), receiver, value, before);
            used.push(Order(3, id, receiver, value, until, salt, vm.addr(key), sig));
        } catch { if (value == priceCopy[id] && value != 0 && !gifts.paused() && gifts.salesOpen()) denied++; }
    }
    function _buyNonce(uint256 id, address receiver, bytes32 salt) internal view returns (bytes32) {
        return gifts.buyNonce(id, receiver, ownerCopy[id], _turn(id), salt);
    }
    function _bought(uint256 id, address payer, address receiver, uint56 value, uint256 before) internal {
        uint256 price = priceCopy[id];
        uint256 fee = (price * 200) / 10_000;
        if (price == 0 || value != price || gifts.paused() || !gifts.salesOpen()) unexpected++;
        if (ownerCopy[id] != payer && usdc.balanceOf(ownerCopy[id]) != before + price - fee) unexpected++;
        (fees, toSellers) = (fees + fee, toSellers + price - fee);
        (ownerCopy[id], priceCopy[id]) = (receiver, 0);
    }

    /// Everything that was ever signed and used, again: by anybody, on the same gift, now or after the pause.
    function repeat(uint256 seed) external {
        if (used.length == 0) return;
        Order memory o = used[seed % used.length];
        if (o.kind == 0) { try gifts.giveWithAuthorization(o.id, o.to, o.payer, o.salt, o.deadline, o.sig) { unexpected++; } catch {} }
        if (o.kind == 1) { try gifts.passOn(o.id, o.to, o.deadline, o.sig) { unexpected++; } catch {} }
        if (o.kind == 2) { try gifts.setPrice(o.id, o.price, o.deadline, o.sig) { unexpected++; } catch {} }
        if (o.kind == 3) { try gifts.buyWithAuthorization(o.id, o.to, o.payer, o.salt, o.deadline, o.sig) { unexpected++; } catch {} }
    }

    /// A signature of somebody who is not its owner.
    function steal(uint256 seed, uint256 who) external {
        (uint256 id, bool any) = _some(seed);
        address thief = person(who);
        if (!any || thief == ownerCopy[id]) return;
        uint256 until = block.timestamp + 1 hours;
        uint32 turn = _turn(id);
        try gifts.passOn(id, thief, until, _order(keyOf(thief), keccak256(abi.encode(gifts.PASS_ON_TYPEHASH(), id, thief, turn, until)))) { unexpected++; } catch {}
        try gifts.setPrice(id, 1, until, _order(keyOf(thief), keccak256(abi.encode(gifts.SET_PRICE_TYPEHASH(), id, uint56(1), turn, until)))) { unexpected++; } catch {}
    }

    /* ── what the owner of the contract does ── */

    function bossActs(uint8 what, uint256 seed) external {
        (uint256 id, bool any) = _some(seed);
        vm.startPrank(boss);
        if (what % 7 == 0) gifts.setSalesOpen(true);
        if (what % 7 == 1) gifts.setSalesOpen(false);
        if (what % 7 == 2) { try gifts.pause() {} catch {} }
        if (what % 7 >= 3 && what % 7 <= 4) { try gifts.unpause() {} catch {} }
        if (what % 7 == 5) gifts.setTreasury(treasuries[seed % 2]);
        if (what % 7 == 6 && any) { try gifts.transferFrom(ownerCopy[id], boss, id) { unexpected++; } catch {} }
        vm.stopPrank();
    }

    function later(uint16 secs) external { vm.warp(block.timestamp + secs); }
}

contract GiftsInvariants is Test {
    GiftsHandler internal handler;
    LedgerChatGifts internal gifts;
    MockUSDC3009 internal usdc;
    uint256 internal constant START = 4 * 1_000_000e6;

    function setUp() public {
        vm.warp(1_800_000_000);
        address boss = address(0xB055);
        usdc = new MockUSDC3009();
        gifts = new LedgerChatGifts(IERC20(address(usdc)), boss, address(0x7EA5), "");
        handler = new GiftsHandler(gifts, usdc, boss);
        LedgerChatGifts.ModelInput[] memory models = new LedgerChatGifts.ModelInput[](2);
        models[0] = LedgerChatGifts.ModelInput(1e6, 9);
        models[1] = LedgerChatGifts.ModelInput(25_999_999, 2); // a price that does not divide evenly, and far fewer than there are combinations
        vm.startPrank(boss);
        gifts.openSeries(3, 3, models);
        gifts.setSalesOpen(true);
        vm.stopPrank();
        targetContract(address(handler));
    }

    /// The contract never keeps money, and not a cent is made or lost.
    function invariant_gifts_keep_no_money_and_the_accounts_add_up() public view {
        assertEq(usdc.balanceOf(address(gifts)), 0);
        uint256 treasury = usdc.balanceOf(handler.treasuries(0)) + usdc.balanceOf(handler.treasuries(1));
        assertEq(treasury, uint256(gifts.paidForGifts()) + handler.fees());
        assertEq(uint256(gifts.paidBetweenPeople()), handler.fees() + handler.toSellers());
        uint256 people;
        for (uint256 i; i < handler.people(); ++i) people += usdc.balanceOf(handler.person(i));
        assertEq(people + treasury, START);
    }

    /// Everyone has what they should, and nothing that had to be refused got through: old signatures, thieves and the owner of the contract included.
    function invariant_nobody_takes_what_is_not_theirs() public view {
        assertEq(handler.unexpected(), 0);
        for (uint256 i; i < handler.count(); ++i) assertEq(gifts.ownerOf(handler.ids(i)), handler.ownerCopy(handler.ids(i)));
    }

    /// Nobody is refused what is theirs to do: whoever has a gift can pass it on even with everything paused, and an honest sale goes through.
    function invariant_nobody_is_refused_what_is_theirs() public view {
        assertEq(handler.denied(), 0);
    }

    /// Never more than were announced, never two alike, and the numbers of the series go one by one.
    function invariant_quantities() public view {
        (,, uint32 a) = gifts.modelOf(1, 0);
        (,, uint32 b) = gifts.modelOf(1, 1);
        (,,,, uint32 cap, uint32 issued) = gifts.seriesOf(1);
        assertLe(a, 9);
        assertLe(b, 2);
        assertEq(uint256(a) + b, issued);
        assertLe(issued, cap);
        assertEq(gifts.totalSupply(), issued);
        assertEq(handler.count(), issued);
    }

    /// What is on sale is exactly what its owner of today put on sale, at that price.
    function invariant_on_sale_is_what_its_owner_asked() public view {
        uint256 selling;
        for (uint256 i; i < handler.count(); ++i) {
            uint256 id = handler.ids(i);
            assertEq(gifts.salePriceOf(id), handler.priceCopy(id));
            if (handler.priceCopy(id) != 0) selling++;
        }
        (, uint256 total) = gifts.forSale(0, 0);
        assertEq(total, selling);
    }
}
