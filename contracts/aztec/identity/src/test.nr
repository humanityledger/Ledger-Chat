// TXE tests for IdentityCredential (run with `aztec test` after `aztec compile`).
// Master prompt task A.3: sanctions, authorised updates, one claim per scope.

use crate::IdentityCredential;
use aztec::{
    context::calls::PrivateCall,
    protocol::{
        abis::function_selector::FunctionSelector, address::AztecAddress, hash::poseidon2_hash_with_separator,
        traits::ToField,
    },
    test::helpers::{authwit::add_private_authwit_from_call, test_environment::TestEnvironment},
};

// Same separators as the contract.
global DOM_SEP__IDENTITY_COMMITMENT: u32 = 120938471;
global DOM_SEP__IDENTITY_LEAF: u32 = 238471092;
global DOM_SEP__MERKLE_NODE: u32 = 349582103;
global DOM_SEP__SANCTION_LIST: u32 = 461728390;
global DOM_SEP__IDENTITY_SCOPE: u32 = 120938473;

global SECRET: Field = 0x5ec2e7;
global SALT: Field = 0x5a17;
global SPAIN: u32 = 724;
global ONE_YEAR: u64 = 365 * 24 * 3600;

struct Setup {
    env: TestEnvironment,
    credential: AztecAddress,
    issuer: AztecAddress,
    user: AztecAddress,
    root: Field,
    expiry: u64,
}

unconstrained fn sanction_list(extra: Field) -> [Field; 16] {
    let mut list = [0; 16];
    list[0] = extra;
    list
}

unconstrained fn sanction_root(list: [Field; 16]) -> Field {
    poseidon2_hash_with_separator(list, DOM_SEP__SANCTION_LIST)
}

/// Root of a depth-32 tree whose leaf 0 is the user's credential and every
/// other node on the path is zero.
unconstrained fn credential_root(user: AztecAddress, jurisdiction: u32, expiry: u64) -> Field {
    let commitment = poseidon2_hash_with_separator([user.to_field(), SECRET], DOM_SEP__IDENTITY_COMMITMENT);
    let mut current = poseidon2_hash_with_separator(
        [commitment, jurisdiction as Field, expiry as Field, SALT],
        DOM_SEP__IDENTITY_LEAF,
    );
    for _ in 0..32 {
        current = poseidon2_hash_with_separator([current, 0], DOM_SEP__MERKLE_NODE);
    }
    current
}

unconstrained fn setup(jurisdiction: u32, extra_sanction: Field) -> Setup {
    let mut env = TestEnvironment::new();
    let issuer = env.create_light_account();
    let user = env.create_light_account();
    let expiry = env.last_block_timestamp() + ONE_YEAR;
    let root = credential_root(user, jurisdiction, expiry);
    let credential = env.deploy("IdentityCredential").with_public_initializer(
        issuer,
        IdentityCredential::interface().constructor(root, sanction_root(sanction_list(extra_sanction)), issuer),
    );
    Setup { env, credential, issuer, user, root, expiry }
}

/// The member's own account claims (authwit_nonce 0); the scope is H(member, app_scope).
unconstrained fn claim(s: Setup, scope: Field, jurisdiction: u32, expiry: u64, list: [Field; 16]) {
    let _ = s.env.call_private(
        s.user,
        IdentityCredential::at(s.credential).verify_and_claim(
            s.user,
            scope,
            s.root,
            SECRET,
            jurisdiction,
            expiry,
            SALT,
            0,
            [0; 32],
            list,
            0,
        ),
    );
}

#[test]
unconstrained fn valid_credential_claims_once_per_scope() {
    let s = setup(SPAIN, 250);
    claim(s, 1, SPAIN, s.expiry, sanction_list(250));
    // A different scope is a separate claim.
    claim(s, 2, SPAIN, s.expiry, sanction_list(250));
    assert(s.env.view_public(IdentityCredential::at(s.credential).get_current_root()) == s.root);
}

#[test(should_fail)]
unconstrained fn second_claim_in_the_same_scope_fails() {
    let s = setup(SPAIN, 250);
    claim(s, 7, SPAIN, s.expiry, sanction_list(250));
    claim(s, 7, SPAIN, s.expiry, sanction_list(250));
}

#[test(should_fail_with = "OFAC/FATF sanctioned jurisdiction [KP]")]
unconstrained fn fixed_sanction_floor_rejects_kp() {
    let s = setup(408, 250);
    claim(s, 1, 408, s.expiry, sanction_list(250));
}

#[test(should_fail_with = "IdentityCredential: sanctioned jurisdiction")]
unconstrained fn committed_sanction_list_rejects_a_member() {
    // 250 is not in the fixed floor, only in the committed list.
    let s = setup(250, 250);
    claim(s, 1, 250, s.expiry, sanction_list(250));
}

#[test(should_fail_with = "sanction list outdated")]
unconstrained fn proof_against_an_old_sanction_list_fails_after_an_update() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_sanction_root(sanction_root(sanction_list(251))));
    claim(s, 1, SPAIN, s.expiry, sanction_list(250));
}

#[test]
unconstrained fn claim_against_the_updated_sanction_list_succeeds() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_sanction_root(sanction_root(sanction_list(251))));
    claim(s, 1, SPAIN, s.expiry, sanction_list(251));
}

#[test(should_fail_with = "only issuer can update sanctions")]
unconstrained fn only_the_issuer_updates_the_sanction_list() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.user, IdentityCredential::at(s.credential).update_sanction_root(1));
}

#[test(should_fail_with = "only issuer can update root")]
unconstrained fn only_the_issuer_updates_the_root() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.user, IdentityCredential::at(s.credential).update_root(1));
}

#[test(should_fail_with = "root mismatch or expired")]
unconstrained fn proof_against_a_replaced_root_fails_after_the_grace_period() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(0x123));
    s.env.mine_block_at(s.env.last_block_timestamp() + 3601);
    claim(s, 1, SPAIN, s.expiry, sanction_list(250));
}

// SEC-I8: a claim proven against the root an update just replaced still lands.
#[test]
unconstrained fn a_claim_against_the_replaced_root_lands_within_the_grace_period() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(0x123));
    claim(s, 1, SPAIN, s.expiry, sanction_list(250));
}

#[test(should_fail_with = "root mismatch or expired")]
unconstrained fn a_revoked_previous_root_is_refused_at_once() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(0x123));
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).revoke_previous_root());
    claim(s, 1, SPAIN, s.expiry, sanction_list(250));
}

#[test(should_fail_with = "only issuer can revoke")]
unconstrained fn only_the_issuer_revokes() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.user, IdentityCredential::at(s.credential).revoke_previous_root());
}

// SEC-I9: two-step rotation.
#[test]
unconstrained fn the_issuer_rotates_in_two_steps() {
    let mut s = setup(SPAIN, 250);
    let next = s.env.create_light_account();
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).propose_issuer(next));
    assert(s.env.view_public(IdentityCredential::at(s.credential).get_issuer()) == s.issuer);
    s.env.call_public(next, IdentityCredential::at(s.credential).accept_issuer());
    assert(s.env.view_public(IdentityCredential::at(s.credential).get_issuer()) == next);
    s.env.call_public(next, IdentityCredential::at(s.credential).update_root(0x456));
}

#[test(should_fail_with = "only issuer can update root")]
unconstrained fn the_old_issuer_loses_its_rights_after_a_rotation() {
    let mut s = setup(SPAIN, 250);
    let next = s.env.create_light_account();
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).propose_issuer(next));
    s.env.call_public(next, IdentityCredential::at(s.credential).accept_issuer());
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(0x789));
}

#[test(should_fail_with = "only the pending issuer can accept")]
unconstrained fn only_the_proposed_address_accepts() {
    let mut s = setup(SPAIN, 250);
    let next = s.env.create_light_account();
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).propose_issuer(next));
    s.env.call_public(s.user, IdentityCredential::at(s.credential).accept_issuer());
}

#[test(should_fail_with = "only issuer can propose")]
unconstrained fn only_the_issuer_proposes() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.user, IdentityCredential::at(s.credential).propose_issuer(s.user));
}

#[test(should_fail_with = "invalid Merkle membership proof")]
unconstrained fn wrong_secret_is_not_a_member() {
    let s = setup(SPAIN, 250);
    let _ = s.env.call_private(
        s.user,
        IdentityCredential::at(s.credential).verify_and_claim(
            s.user, 1, s.root, SECRET + 1, SPAIN, s.expiry, SALT, 0, [0; 32], sanction_list(250), 0,
        ),
    );
}

#[test(should_fail_with = "credential expired")]
unconstrained fn expired_credential_fails() {
    let mut env = TestEnvironment::new();
    let issuer = env.create_light_account();
    let user = env.create_light_account();
    let expiry = env.last_block_timestamp() + 10;
    let root = credential_root(user, SPAIN, expiry);
    let credential = env.deploy("IdentityCredential").with_public_initializer(
        issuer,
        IdentityCredential::interface().constructor(root, sanction_root(sanction_list(250)), issuer),
    );
    env.mine_block_at(expiry + 100);
    let s = Setup { env, credential, issuer, user, root, expiry };
    claim(s, 1, SPAIN, expiry, sanction_list(250));
}

unconstrained fn deploy_with_root(initial_root: Field) -> Setup {
    let mut env = TestEnvironment::new();
    let issuer = env.create_light_account();
    let user = env.create_light_account();
    let expiry = env.last_block_timestamp() + ONE_YEAR;
    let root = credential_root(user, SPAIN, expiry);
    let credential = env.deploy("IdentityCredential").with_public_initializer(
        issuer,
        IdentityCredential::interface().constructor(initial_root, sanction_root(sanction_list(250)), issuer),
    );
    Setup { env, credential, issuer, user, root, expiry }
}

// The testnet instance was deployed with a placeholder root: once the issuer
// publishes the real root, members can claim.
#[test]
unconstrained fn the_issuer_replaces_a_placeholder_root_and_members_claim() {
    let s = deploy_with_root(0x12345678);
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(s.root));
    claim(s, 1, SPAIN, s.expiry, sanction_list(250));
    assert(s.env.view_public(IdentityCredential::at(s.credential).get_current_root()) == s.root);
}

#[test(should_fail_with = "identity root not set")]
unconstrained fn no_claim_before_a_root_is_set() {
    let s = deploy_with_root(0);
    claim(s, 1, SPAIN, s.expiry, sanction_list(250));
}

// Internal security review (18 November 2026): one negative test per assert.
#[test(should_fail_with = "empty root rejected")]
unconstrained fn the_issuer_cannot_set_an_empty_root() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(0));
}

#[test(should_fail_with = "no pending issuer")]
unconstrained fn accept_without_a_proposal_fails() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.user, IdentityCredential::at(s.credential).accept_issuer());
}

#[test(should_fail_with = "OFAC/FATF sanctioned jurisdiction [IR]")]
unconstrained fn fixed_sanction_floor_rejects_ir() {
    let s = setup(364, 250);
    claim(s, 1, 364, s.expiry, sanction_list(250));
}

#[test(should_fail_with = "OFAC/FATF sanctioned jurisdiction [SY]")]
unconstrained fn fixed_sanction_floor_rejects_sy() {
    let s = setup(760, 250);
    claim(s, 1, 760, s.expiry, sanction_list(250));
}

#[test(should_fail_with = "OFAC/FATF sanctioned jurisdiction [CU]")]
unconstrained fn fixed_sanction_floor_rejects_cu() {
    let s = setup(192, 250);
    claim(s, 1, 192, s.expiry, sanction_list(250));
}

#[test(should_fail_with = "invalid null jurisdiction")]
unconstrained fn a_null_jurisdiction_fails() {
    let s = setup(0, 250);
    claim(s, 1, 0, s.expiry, sanction_list(250));
}

// ─── Security review, 6 December 2026 ────────────────────────────────────────

/// The member is a contract account, so it can sign authentication witnesses. The application is
/// a contract (../test_identity_app) that the member calls: H-1 is for an application contract
/// claiming inside the member's own transaction. The witness is checked by the member's account
/// contract, whose signing key note is only readable in a transaction the member proves, so a
/// transaction sent by any other account cannot use it (the first version of these tests sent it
/// from the application and failed with "Failed to get a note").
unconstrained fn setup_with_app() -> (Setup, AztecAddress) {
    let mut env = TestEnvironment::new();
    let issuer = env.create_light_account();
    let user = env.create_contract_account();
    let app = env.deploy("../test_identity_app/@test_identity_app/TestIdentityApp").without_initializer();
    let expiry = env.last_block_timestamp() + ONE_YEAR;
    let root = credential_root(user, SPAIN, expiry);
    let credential = env.deploy("IdentityCredential").with_public_initializer(
        issuer,
        IdentityCredential::interface().constructor(root, sanction_root(sanction_list(250)), issuer),
    );
    (Setup { env, credential, issuer, user, root, expiry }, app)
}

/// The member's transaction: member -> application -> IdentityCredential.verify_and_claim(member, ...).
unconstrained fn app_claim(s: Setup, app: AztecAddress, app_scope: Field, nonce: Field, with_authwit: bool) {
    let list = sanction_list(250);
    let verify = IdentityCredential::at(s.credential).verify_and_claim(
        s.user, app_scope, s.root, SECRET, SPAIN, s.expiry, SALT, 0, [0; 32], list, nonce,
    );
    if with_authwit {
        // The member authorises the application, as caller, for exactly these arguments.
        add_private_authwit_from_call(s.env, s.user, app, verify);
    }
    let mut args: [Field; 58] = [0; 58];
    args[0] = s.credential.to_field();
    args[1] = s.user.to_field();
    args[2] = app_scope;
    args[3] = s.root;
    args[4] = SECRET;
    args[5] = SPAIN as Field;
    args[6] = s.expiry as Field;
    args[7] = SALT;
    args[8] = 0;
    for i in 0..16 {
        args[41 + i] = list[i];
    }
    args[57] = nonce;
    let call: PrivateCall<9, 58, ()> = PrivateCall::new(
        app,
        FunctionSelector::from_signature(
            "claim_for((Field),(Field),Field,Field,Field,u32,u64,Field,u32,[Field;32],[Field;16],Field)",
        ),
        "claim_for",
        args,
    );
    let _ = s.env.call_private(s.user, call);
}

// H-1: an application proves "one verified human" for the member, with the member's witness.
#[test]
unconstrained fn an_application_claims_for_the_member_with_its_authwit() {
    let (s, app) = setup_with_app();
    app_claim(s, app, 5, 1, true);
    // The member's own claim with the same app_scope is a different scope (bound to the caller).
    claim(s, 5, SPAIN, s.expiry, sanction_list(250));
}

#[test(should_fail)]
unconstrained fn an_application_cannot_claim_without_the_members_authwit() {
    let (s, app) = setup_with_app();
    app_claim(s, app, 5, 1, false);
}

// One human, once, in the application's scope: a second witness does not open the scope again.
#[test(should_fail)]
unconstrained fn an_application_scope_is_claimed_once() {
    let (s, app) = setup_with_app();
    app_claim(s, app, 5, 1, true);
    app_claim(s, app, 5, 2, true);
}

#[test]
unconstrained fn the_scope_is_bound_to_the_caller() {
    let (s, app) = setup_with_app();
    let expected = poseidon2_hash_with_separator([app.to_field(), 5], DOM_SEP__IDENTITY_SCOPE);
    let got = s.env.execute_utility(IdentityCredential::at(s.credential).scope_of(app, 5));
    assert(got == expected);
    assert(got != poseidon2_hash_with_separator([s.user.to_field(), 5], DOM_SEP__IDENTITY_SCOPE));
}

// R-2
#[test(should_fail_with = "zero issuer")]
unconstrained fn the_constructor_refuses_a_zero_issuer() {
    let mut env = TestEnvironment::new();
    let deployer = env.create_light_account();
    let _ = env.deploy("IdentityCredential").with_public_initializer(
        deployer,
        IdentityCredential::interface().constructor(0, sanction_root(sanction_list(250)), AztecAddress::zero()),
    );
}

#[test(should_fail_with = "empty sanction root rejected")]
unconstrained fn the_constructor_refuses_an_empty_sanction_root() {
    let mut env = TestEnvironment::new();
    let issuer = env.create_light_account();
    let _ = env.deploy("IdentityCredential").with_public_initializer(
        issuer,
        IdentityCredential::interface().constructor(0, 0, issuer),
    );
}

// L-1
#[test(should_fail_with = "empty sanction root rejected")]
unconstrained fn the_issuer_cannot_set_an_empty_sanction_root() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_sanction_root(0));
}

// L-2 / SEC-I11: two quick updates keep both replaced roots within their grace periods.
#[test]
unconstrained fn a_claim_against_the_root_before_two_quick_updates_still_lands() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(0x123));
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(0x456));
    claim(s, 1, SPAIN, s.expiry, sanction_list(250));
}

#[test(should_fail_with = "two roots still in their grace period")]
unconstrained fn a_third_update_inside_both_grace_periods_is_refused() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(0x123));
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(0x456));
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(0x789));
}

#[test]
unconstrained fn a_third_update_goes_through_after_a_revocation() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(0x123));
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(0x456));
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).revoke_previous_root());
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(s.root));
    claim(s, 1, SPAIN, s.expiry, sanction_list(250));
}

#[test]
unconstrained fn a_third_update_goes_through_once_the_grace_periods_are_over() {
    let s = setup(SPAIN, 250);
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(0x123));
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(0x456));
    s.env.mine_block_at(s.env.last_block_timestamp() + 3601);
    s.env.call_public(s.issuer, IdentityCredential::at(s.credential).update_root(s.root));
    claim(s, 1, SPAIN, s.expiry, sanction_list(250));
}
