module CounterConst {
  const Limit: int

  var count: int

  action init = count' = 0

  action Increment = all {
    count < Limit,
    count' = count + 1,
  }

  action Reset = all {
    count != 0,
    count' = 0,
  }

  action step = any { Increment, Reset }

  invariant nonNegative = count >= 0
  invariant notTwo = count != 2
}
