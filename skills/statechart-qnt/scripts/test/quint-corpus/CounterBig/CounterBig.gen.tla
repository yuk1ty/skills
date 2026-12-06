------------------------------ MODULE CounterBig ------------------------------

EXTENDS Integers, Sequences, FiniteSets, TLC, Apalache, Variants

VARIABLE
  (*
    @type: Int;
  *)
  count

(*
  @type: (() => Bool);
*)
Increment == count < 999 /\ count' := count + 1

(*
  @type: (() => Bool);
*)
Reset == count /= 0 /\ count' := 0

(*
  @type: (() => Bool);
*)
nonNegative == count >= 0

(*
  @type: (() => Bool);
*)
notNine == count /= 9

(*
  @type: (() => Bool);
*)
init == count = 0

(*
  @type: (() => Bool);
*)
step == Increment \/ Reset

(*
  @type: (() => Bool);
*)
q_init == init

(*
  @type: (() => Bool);
*)
q_inv == (nonNegative /\ notNine)

(*
  @type: (() => Bool);
*)
q_step == step

================================================================================
