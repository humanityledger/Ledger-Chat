// Tests of the admission circuit. Every constraint has a witness that breaks it and nothing else, so a constraint that is
// taken away makes one of them fail (scripts/security/noir-negative-tests.mjs and noir-mutate.mjs check that from outside).
use crate::{human_id, leaf_hash, main, merkle_root, SANCTION_SLOTS, scoped_tag, TREE_DEPTH};
use crate::DOM_SEP__G8_SANCTIONS;
use aztec::protocol::hash::poseidon2_hash_with_separator;

global S: Field = 11;
global SCOPE: Field = 1234;
global SALT: Field = 77;
global INDEX: u32 = 5;
global EXPIRES: u64 = 100;
global ATTRS: u32 = 9;
global SPAIN: u32 = 724;

fn sanction_root(list: [Field; SANCTION_SLOTS]) -> Field {
    poseidon2_hash_with_separator(list, DOM_SEP__G8_SANCTIONS)
}

/// The list used in the tests: two countries of the updatable part, in its first and in its last place.
fn list() -> [Field; SANCTION_SLOTS] {
    let mut l = [0; SANCTION_SLOTS];
    l[0] = 643;
    l[SANCTION_SLOTS - 1] = 112;
    l
}

fn path() -> [Field; TREE_DEPTH] {
    let mut p = [0; TREE_DEPTH];
    for i in 0..TREE_DEPTH {
        p[i] = (i + 1) as Field;
    }
    p
}

/// A person of `jurisdiction` with everything else in order: what is wrong in a test is only what the test changes.
fn admit(jurisdiction: u32, t_min: u64, tier_mask: u32) {
    let root = merkle_root(leaf_hash(human_id(S), jurisdiction, EXPIRES, ATTRS, SALT), INDEX, path());
    main(root, sanction_root(list()), SCOPE, scoped_tag(S, SCOPE), 555, t_min, tier_mask, S, jurisdiction, EXPIRES, ATTRS, SALT, INDEX, path(), list());
}

/// The same person of Spain, with the public inputs or the private ones given one by one.
fn admit_with(root: Field, sroot: Field, tag: Field, binding: Field, s_human: Field, jurisdiction: u32, t_exp: u64, attrs: u32, salt: Field, index: u32, siblings: [Field; TREE_DEPTH], l: [Field; SANCTION_SLOTS]) {
    main(root, sroot, SCOPE, tag, binding, 50, 9, s_human, jurisdiction, t_exp, attrs, salt, index, siblings, l);
}
fn good_root() -> Field {
    merkle_root(leaf_hash(human_id(S), SPAIN, EXPIRES, ATTRS, SALT), INDEX, path())
}

#[test]
fn honest_prover_passes() {
    admit(SPAIN, 50, 9);
    admit_with(good_root(), sanction_root(list()), scoped_tag(S, SCOPE), 555, S, SPAIN, EXPIRES, ATTRS, SALT, INDEX, path(), list());
}

#[test]
fn the_edges_pass() {
    admit(SPAIN, EXPIRES, 0); // it expires in this very second, and no level is asked for
    admit(1, 0, 9);
    admit(0xffffffff, 0, 1);
}

#[test]
fn tag_is_per_scope() {
    assert(scoped_tag(42, 1) != scoped_tag(42, 2));
    assert(scoped_tag(42, 1) != scoped_tag(43, 1));
}

#[test]
fn a_leaf_is_not_a_node_nor_a_tag() {
    // The same two or five numbers mean something else in another place of the circuit.
    assert(merkle_root(7, 0, [9; TREE_DEPTH]) != merkle_root(scoped_tag(7, 9), 0, [9; TREE_DEPTH]));
    assert(poseidon2_hash_with_separator([7, 9], crate::DOM_SEP__G8_NODE) != scoped_tag(7, 9));
    assert(human_id(7) != poseidon2_hash_with_separator([7], crate::DOM_SEP__G8_LEAF));
}

// ── 1. Membership: every part of the leaf and of the path counts ─────────────────────────────────

#[test(should_fail_with = "G8: not in the registry")]
fn another_root() {
    admit_with(good_root() + 1, sanction_root(list()), scoped_tag(S, SCOPE), 555, S, SPAIN, EXPIRES, ATTRS, SALT, INDEX, path(), list());
}

#[test(should_fail_with = "G8: not in the registry")]
fn another_secret() {
    admit_with(good_root(), sanction_root(list()), scoped_tag(S + 1, SCOPE), 555, S + 1, SPAIN, EXPIRES, ATTRS, SALT, INDEX, path(), list());
}

#[test(should_fail_with = "G8: not in the registry")]
fn another_country_than_the_one_in_the_leaf() {
    admit_with(good_root(), sanction_root(list()), scoped_tag(S, SCOPE), 555, S, SPAIN + 1, EXPIRES, ATTRS, SALT, INDEX, path(), list());
}

#[test(should_fail_with = "G8: not in the registry")]
fn a_later_day_than_the_one_in_the_leaf() {
    admit_with(good_root(), sanction_root(list()), scoped_tag(S, SCOPE), 555, S, SPAIN, EXPIRES + 1, ATTRS, SALT, INDEX, path(), list());
}

#[test(should_fail_with = "G8: not in the registry")]
fn more_attributes_than_the_ones_in_the_leaf() {
    admit_with(good_root(), sanction_root(list()), scoped_tag(S, SCOPE), 555, S, SPAIN, EXPIRES, 15, SALT, INDEX, path(), list());
}

#[test(should_fail_with = "G8: not in the registry")]
fn another_salt() {
    admit_with(good_root(), sanction_root(list()), scoped_tag(S, SCOPE), 555, S, SPAIN, EXPIRES, ATTRS, SALT + 1, INDEX, path(), list());
}

#[test(should_fail_with = "G8: not in the registry")]
fn another_place_in_the_tree() {
    admit_with(good_root(), sanction_root(list()), scoped_tag(S, SCOPE), 555, S, SPAIN, EXPIRES, ATTRS, SALT, INDEX ^ (1 << 31), path(), list());
}

#[test(should_fail_with = "G8: not in the registry")]
fn another_sibling() {
    let mut p = path();
    p[TREE_DEPTH - 1] = 0;
    admit_with(good_root(), sanction_root(list()), scoped_tag(S, SCOPE), 555, S, SPAIN, EXPIRES, ATTRS, SALT, INDEX, p, list());
}

// ── 2. Sanctions: the fixed floor and the list, and the list is the published one ─────────────────

#[test(should_fail_with = "G8: null jurisdiction")]
fn no_country() {
    admit(0, 50, 9);
}

#[test(should_fail_with = "G8: sanctioned [KP]")]
fn floor_kp() {
    admit(408, 50, 9);
}

#[test(should_fail_with = "G8: sanctioned [IR]")]
fn floor_ir() {
    admit(364, 50, 9);
}

#[test(should_fail_with = "G8: sanctioned [SY]")]
fn floor_sy() {
    admit(760, 50, 9);
}

#[test(should_fail_with = "G8: sanctioned [CU]")]
fn floor_cu() {
    admit(192, 50, 9);
}

#[test(should_fail_with = "G8: sanctioned jurisdiction")]
fn first_of_the_list() {
    admit(643, 50, 9);
}

#[test(should_fail_with = "G8: sanctioned jurisdiction")]
fn last_of_the_list() {
    admit(112, 50, 9);
}

#[test(should_fail_with = "G8: sanction root")]
fn a_shorter_list_than_the_published_one() {
    // Somebody of a country of the list gives a list without it: the root of the published one does not match.
    let root = merkle_root(leaf_hash(human_id(S), 112, EXPIRES, ATTRS, SALT), INDEX, path());
    let mut mine = list();
    mine[SANCTION_SLOTS - 1] = 0;
    admit_with(root, sanction_root(list()), scoped_tag(S, SCOPE), 555, S, 112, EXPIRES, ATTRS, SALT, INDEX, path(), mine);
}

// ── 3. Freshness and level ────────────────────────────────────────────────────────────────────────

#[test(should_fail_with = "G8: credential expired")]
fn a_second_late() {
    admit(SPAIN, EXPIRES + 1, 9);
}

#[test(should_fail_with = "G8: tier not met")]
fn a_level_it_does_not_have() {
    admit(SPAIN, 50, 2);
}

#[test(should_fail_with = "G8: tier not met")]
fn only_a_part_of_the_level() {
    admit(SPAIN, 50, 11);
}

// ── 4 and 5. The tag of this person here, and what the proof is tied to ───────────────────────────

#[test(should_fail_with = "G8: wrong tag")]
fn the_tag_of_somebody_else() {
    admit_with(good_root(), sanction_root(list()), scoped_tag(S + 1, SCOPE), 555, S, SPAIN, EXPIRES, ATTRS, SALT, INDEX, path(), list());
}

#[test(should_fail_with = "G8: wrong tag")]
fn the_tag_of_this_person_for_another_place() {
    admit_with(good_root(), sanction_root(list()), scoped_tag(S, SCOPE + 1), 555, S, SPAIN, EXPIRES, ATTRS, SALT, INDEX, path(), list());
}

#[test(should_fail_with = "G8: missing context binding")]
fn tied_to_nothing() {
    admit_with(good_root(), sanction_root(list()), scoped_tag(S, SCOPE), 0, S, SPAIN, EXPIRES, ATTRS, SALT, INDEX, path(), list());
}
