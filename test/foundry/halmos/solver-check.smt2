; One question with an answer, x = 1: a uint64 kept in a 256-bit word, as every date of the contracts is, plus one, is still a small number.
; A solver that says "unsat" is not to be trusted with test/foundry/halmos.
;   z3 4.x: sat. yices 2.6.4 and 2.6.5: unsat, also with x = 1 written in (26 Dec 2026). Found because a false property passed: halmos.toml.
(set-logic QF_BV)
(declare-fun x () (_ BitVec 256))
(assert (= x (_ bv1 256)))
(assert (= ((_ extract 63 18) (bvadd (_ bv1 64) ((_ extract 63 0) x))) (_ bv0 46)))
(check-sat)
