module CounterBig {
  var count: int

  action init = count' = 0

  action Increment = all {
    count < 999,
    count' = count + 1,
  }

  action Reset = all {
    count != 0,
    count' = 0,
  }

  action step = any { Increment, Reset }

  invariant nonNegative = count >= 0
  invariant notNine = count != 9
}
