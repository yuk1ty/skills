----------------------------- MODULE CounterConst -----------------------------

EXTENDS Integers, Sequences, FiniteSets, TLC, Apalache, Variants

CONSTANT
  (*
    @type: Int;
  *)
  Limit

VARIABLE
  (*
    @type: Int;
  *)
  count

(*
  @type: (() => Bool);
*)
Increment == count < Limit /\ count' := count + 1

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
notTwo == count /= 2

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
q_inv == (nonNegative /\ notTwo)

(*
  @type: (() => Bool);
*)
q_step == step

================================================================================
