// TXE tests for SolvencyVault (run with `aztec test` after `aztec compile` of this crate and of ../test_token).
// The token is the test-only contracts/aztec/test_token, called through raw selectors.

use crate::SolvencyVault;
use aztec::{
    context::calls::{PrivateCall, UtilityCall},
    protocol::{abis::function_selector::FunctionSelector, address::AztecAddress, traits::ToField},
    test::helpers::{
        authwit::add_private_authwit_from_call,
        test_environment::{CallPrivateOptions, ExecuteUtilityOptions, TestEnvironment},
    },
};

global MINTED: u128 = 100000;
global AMOUNT: u128 = 70000;
global LOCK: u64 = 86400;
global VAULT: Field = 0x7a;
global CTX: Field = 0xc7;

struct Setup {
    env: TestEnvironment,
    token: AztecAddress,
    vault: AztecAddress,
    ana: AztecAddress,
    luis: AztecAddress,
    eve: AztecAddress,
}

unconstrained fn mint(env: TestEnvironment, token: AztecAddress, to: AztecAddress, amount: u128) {
    let call: PrivateCall<15, 2, ()> = PrivateCall::new(
        token,
        FunctionSelector::from_signature("mint_to_private((Field),u128)"),
        "mint_to_private",
        [to.to_field(), amount as Field],
    );
    env.call_private(to, call);
}

unconstrained fn balance(env: TestEnvironment, token: AztecAddress, owner: AztecAddress) -> u128 {
    let call: UtilityCall<18, 1, u128> = UtilityCall::new(
        token,
        FunctionSelector::from_signature("balance_of_private((Field))"),
        "balance_of_private",
        [owner.to_field()],
    );
    env.execute_utility_opts(ExecuteUtilityOptions::new().with_from(owner), call)
}

unconstrained fn setup() -> Setup {
    let mut env = TestEnvironment::new();
    let ana = env.create_contract_account();
    let luis = env.create_contract_account();
    let eve = env.create_contract_account();
    let token = env.deploy("../test_token/@test_token/TestToken").without_initializer();
    let vault = env.deploy("SolvencyVault").with_public_initializer(ana, SolvencyVault::interface().constructor(token));
    mint(env, token, ana, MINTED);
    Setup { env, token, vault, ana, luis, eve }
}

unconstrained fn lock_as(s: Setup, who: AztecAddress, id: Field, amount: u128, until: u64, nonce: Field) {
    let pull: PrivateCall<19, 4, ()> = PrivateCall::new(
        s.token,
        FunctionSelector::from_signature("transfer_in_private((Field),(Field),u128,Field)"),
        "transfer_in_private",
        [who.to_field(), s.vault.to_field(), amount as Field, nonce],
    );
    add_private_authwit_from_call(s.env, who, s.vault, pull);
    s.env.call_private(who, SolvencyVault::at(s.vault).lock(id, amount, until, nonce));
}

/// Ana locks 70,000 of her 100,000 for a day.
unconstrained fn locked() -> (Setup, u64) {
    let s = setup();
    let until = s.env.last_block_timestamp() + LOCK;
    lock_as(s, s.ana, VAULT, AMOUNT, until, 11);
    (s, until)
}

unconstrained fn attest(s: Setup, who: AztecAddress, to: AztecAddress, threshold: u128, until: u64, ctx: Field) {
    s.env.call_private(who, SolvencyVault::at(s.vault).attest(VAULT, to, threshold, until, ctx));
}

// Release spends the vault's own token notes, so the call needs its scope as well as the caller's.
unconstrained fn release(s: Setup, who: AztecAddress) {
    s.env.call_private_opts(
        who,
        CallPrivateOptions::new().with_additional_scopes([s.vault]),
        SolvencyVault::at(s.vault).release(VAULT),
    );
}

unconstrained fn answer(s: Setup, reader: AztecAddress, holder: AztecAddress, ctx: Field) -> SolvencyVault::AnswerView {
    s.env.execute_utility_opts(
        ExecuteUtilityOptions::new().with_from(reader),
        SolvencyVault::at(s.vault).answer_view(reader, holder, ctx),
    )
}

unconstrained fn vault_of(s: Setup, owner: AztecAddress) -> SolvencyVault::VaultView {
    s.env.execute_utility_opts(
        ExecuteUtilityOptions::new().with_from(owner),
        SolvencyVault::at(s.vault).vault_view(owner, VAULT),
    )
}

#[test]
unconstrained fn who_asks_learns_the_threshold_and_the_day_and_nothing_else() {
    let (s, until) = locked();
    assert(balance(s.env, s.token, s.ana) == MINTED - AMOUNT);
    assert(balance(s.env, s.token, s.vault) == AMOUNT);

    attest(s, s.ana, s.luis, 10000, until - 100, CTX);

    let a = answer(s, s.luis, s.ana, CTX);
    assert(a.found);
    assert(a.threshold == 10000);
    assert(a.guaranteed_until == until - 100);
    // Luis holds no vault note: the amount is Ana's to know.
    assert(!vault_of(s, s.luis).found);
    // The vault is as it was.
    let v = vault_of(s, s.ana);
    assert(v.found & (v.amount == AMOUNT) & (v.until == until));
    assert(balance(s.env, s.token, s.vault) == AMOUNT);
}

#[test]
unconstrained fn an_answer_is_for_one_person_one_question_and_one_holder() {
    let (s, until) = locked();
    attest(s, s.ana, s.luis, 10000, until, CTX);
    assert(!answer(s, s.eve, s.ana, CTX).found);
    assert(!answer(s, s.luis, s.ana, CTX + 1).found);
    assert(!answer(s, s.luis, s.eve, CTX).found);
}

#[test]
unconstrained fn the_exact_amount_and_the_exact_day_can_be_shown() {
    let (s, until) = locked();
    attest(s, s.ana, s.luis, AMOUNT, until, CTX);
    let a = answer(s, s.luis, s.ana, CTX);
    assert(a.found & (a.threshold == AMOUNT) & (a.guaranteed_until == until));
}

#[test]
unconstrained fn many_answers_and_then_everything_comes_back() {
    let (s, until) = locked();
    attest(s, s.ana, s.luis, 1, until, CTX);
    attest(s, s.ana, s.eve, 50000, until - 1, CTX);
    attest(s, s.ana, s.luis, 60000, until, CTX + 1);
    assert(answer(s, s.luis, s.ana, CTX + 1).threshold == 60000);

    s.env.mine_block_at(until + 1);
    release(s, s.ana);
    assert(balance(s.env, s.token, s.ana) == MINTED);
    assert(balance(s.env, s.token, s.vault) == 0);
    assert(!vault_of(s, s.ana).found);
}

#[test(should_fail_with = "the vault holds less")]
unconstrained fn more_than_there_is_cannot_be_shown() {
    let (s, until) = locked();
    attest(s, s.ana, s.luis, AMOUNT + 1, until, CTX);
}

#[test(should_fail_with = "the vault opens before")]
unconstrained fn a_later_day_cannot_be_promised() {
    let (s, until) = locked();
    attest(s, s.ana, s.luis, 1, until + 1, CTX);
}

#[test(should_fail_with = "the day is in the past")]
unconstrained fn a_day_that_passed_cannot_be_promised() {
    let (s, until) = locked();
    s.env.mine_block_at(until);
    attest(s, s.ana, s.luis, 1, until, CTX);
}

#[test(should_fail_with = "zero threshold")]
unconstrained fn at_least_nothing_is_not_an_answer() {
    let (s, until) = locked();
    attest(s, s.ana, s.luis, 0, until, CTX);
}

#[test(should_fail_with = "zero context")]
unconstrained fn an_answer_needs_a_question() {
    let (s, until) = locked();
    attest(s, s.ana, s.luis, 1, until, 0);
}

#[test(should_fail_with = "vault not found")]
unconstrained fn nobody_answers_with_the_vault_of_somebody_else() {
    let (s, until) = locked();
    attest(s, s.eve, s.luis, 1, until, CTX);
}

#[test(should_fail_with = "still locked")]
unconstrained fn the_vault_does_not_open_before_its_day() {
    let (s, _) = locked();
    release(s, s.ana);
}

#[test(should_fail_with = "still locked")]
unconstrained fn it_does_not_open_at_the_last_second_either() {
    let (s, until) = locked();
    s.env.mine_block_at(until);
    release(s, s.ana);
}

#[test(should_fail_with = "vault not found")]
unconstrained fn nobody_takes_the_vault_of_somebody_else() {
    let (s, until) = locked();
    s.env.mine_block_at(until + 1);
    release(s, s.eve);
}

#[test(should_fail_with = "vault not found")]
unconstrained fn it_opens_once() {
    let (s, until) = locked();
    s.env.mine_block_at(until + 1);
    release(s, s.ana);
    release(s, s.ana);
}

#[test(should_fail_with = "vault not found")]
unconstrained fn an_open_vault_proves_nothing() {
    let (s, until) = locked();
    s.env.mine_block_at(until + 1);
    release(s, s.ana);
    attest(s, s.ana, s.luis, 1, s.env.last_block_timestamp() + 60, CTX);
}

#[test(should_fail)]
unconstrained fn one_id_is_one_vault() {
    let (s, until) = locked();
    lock_as(s, s.ana, VAULT, 1, until, 12);
}

#[test(should_fail_with = "zero vault id")]
unconstrained fn a_vault_needs_an_id() {
    let s = setup();
    lock_as(s, s.ana, 0, 1, s.env.last_block_timestamp() + LOCK, 11);
}

#[test(should_fail_with = "the day is in the past")]
unconstrained fn a_vault_that_opens_yesterday_is_refused() {
    let s = setup();
    lock_as(s, s.ana, VAULT, 1, s.env.last_block_timestamp() - 1, 11);
}

#[test(should_fail_with = "zero amount")]
unconstrained fn an_empty_vault_is_refused() {
    let s = setup();
    lock_as(s, s.ana, VAULT, 0, s.env.last_block_timestamp() + LOCK, 11);
}

#[test(should_fail_with = "above the maximum")]
unconstrained fn the_cap_holds() {
    let s = setup();
    lock_as(s, s.ana, VAULT, 100000001, s.env.last_block_timestamp() + LOCK, 11);
}

#[test(should_fail_with = "locked for too long")]
unconstrained fn a_wrong_date_cannot_lock_the_money_for_years() {
    let s = setup();
    lock_as(s, s.ana, VAULT, 1, s.env.last_block_timestamp() + 40 * 86400, 11);
}
