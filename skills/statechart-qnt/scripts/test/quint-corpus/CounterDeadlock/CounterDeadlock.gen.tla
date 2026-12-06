---------------------------- MODULE CounterDeadlock ----------------------------

EXTENDS Integers, Sequences, FiniteSets, TLC, Apalache, Variants

VARIABLE
  (*
    @type: Int;
  *)
  count

(*
  @type: (() => Bool);
*)
Increment == count < 5 /\ count' := count + 1

(*
  @type: (() => Bool);
*)
nonNegative == count >= 0

(*
  @type: (() => Bool);
*)
init == count = 0

(*
  @type: (() => Bool);
*)
step == Increment

(*
  @type: (() => Bool);
*)
q_init == init

(*
  @type: (() => Bool);
*)
q_inv == nonNegative

(*
  @type: (() => Bool);
*)
q_step == step

================================================================================
