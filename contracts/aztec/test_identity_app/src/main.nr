// contracts/aztec/test_identity_app/src/main.nr
//
// TEST ONLY — never deploy. The smallest "application" for the TXE tests of
// IdentityCredential (security review of 6 December 2026, H-1 and SEC-I10).
//
// The member sends the transaction and calls this contract; this contract asks
// IdentityCredential to claim "one verified human" for the member in its own
// scope, H(this_address, app_scope). That is the flow H-1 is for: the member's
// authentication witness is checked by the member's account contract, whose
// signing key note is only readable inside a transaction the member proves. A
// call sent by another account cannot be authorised this way, by design.
//
// Called through a raw selector, like ../test_token from the escrow tests, so the
// two crates do not depend on each other.

use aztec::macros::aztec;

#[aztec]
pub contract TestIdentityApp {
    use aztec::{
        macros::functions::external,
        protocol::{abis::function_selector::FunctionSelector, address::AztecAddress, traits::ToField},
    };

    global VERIFY_AND_CLAIM: FunctionSelector = FunctionSelector::from_signature(
        "verify_and_claim((Field),Field,Field,Field,u32,u64,Field,u32,[Field;32],[Field;16],Field)",
    );

    /// Claims for `member` in this application's scope. Every argument is passed through unchanged.
    #[external("private")]
    fn claim_for(
        credential: AztecAddress,
        member: AztecAddress,
        app_scope: Field,
        merkle_root: Field,
        secret: Field,
        jurisdiction: u32,
        expiry: u64,
        salt: Field,
        leaf_index: u32,
        siblings: [Field; 32],
        sanction_list: [Field; 16],
        authwit_nonce: Field,
    ) {
        let mut args: [Field; 57] = [0; 57];
        args[0] = member.to_field();
        args[1] = app_scope;
        args[2] = merkle_root;
        args[3] = secret;
        args[4] = jurisdiction as Field;
        args[5] = expiry as Field;
        args[6] = salt;
        args[7] = leaf_index as Field;
        for i in 0..32 {
            args[8 + i] = siblings[i];
        }
        for i in 0..16 {
            args[40 + i] = sanction_list[i];
        }
        args[56] = authwit_nonce;
        let _ = self.context.call_private_function(credential, VERIFY_AND_CLAIM, args);
    }
}
