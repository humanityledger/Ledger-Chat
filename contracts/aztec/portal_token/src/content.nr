// Message contents shared with contracts/portal/AztecMessaging.sol (sha256ToField of the ABI encoding).

use aztec::protocol::hash::sha256_to_field;

/// sha256ToField(abi.encodeWithSignature("mint_to_private(uint256)", amount)), as HLPortal builds it.
pub fn mint_to_private_content(amount: u128) -> Field {
    // keccak256("mint_to_private(uint256)")[0..4]
    let selector: [u8; 4] = [0x8b, 0x3a, 0xf5, 0xe8];
    let amount_bytes: [u8; 32] = (amount as Field).to_be_bytes();
    let mut data = [0 as u8; 36];
    for i in 0..4 {
        data[i] = selector[i];
    }
    for i in 0..32 {
        data[4 + i] = amount_bytes[i];
    }
    sha256_to_field(data)
}

/// sha256ToField(abi.encodeWithSignature("withdraw(address,uint256,address,bool)", recipient, amount, caller,
/// unwrap)). The unwrap flag is in the message (security review L-5, 6 December 2026): whoever executes
/// the withdrawal on L1 can no longer choose between ETH and WETH for the recipient.
pub fn withdraw_content(recipient: Field, amount: u128, caller_on_l1: Field, unwrap: bool) -> Field {
    // keccak256("withdraw(address,uint256,address,bool)")[0..4]
    let selector: [u8; 4] = [0x12, 0xee, 0xff, 0x7e];
    let recipient_bytes: [u8; 32] = recipient.to_be_bytes();
    let amount_bytes: [u8; 32] = (amount as Field).to_be_bytes();
    let caller_bytes: [u8; 32] = caller_on_l1.to_be_bytes();
    let mut data = [0 as u8; 132];
    for i in 0..4 {
        data[i] = selector[i];
    }
    for i in 0..32 {
        data[4 + i] = recipient_bytes[i];
        data[36 + i] = amount_bytes[i];
        data[68 + i] = caller_bytes[i];
    }
    // ABI bool: a 32-byte word, 1 or 0 in its last byte (bytes 100..130 stay zero).
    data[131] = if unwrap { 1 } else { 0 };
    sha256_to_field(data)
}
