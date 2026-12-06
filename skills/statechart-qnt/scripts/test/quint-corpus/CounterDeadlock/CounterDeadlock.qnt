module CounterDeadlock {
  var count: int

  action init = count' = 0

  action Increment = all {
    count < 5,
    count' = count + 1,
  }

  // The counter stops at 5 and no step leads out of it.
  action step = any { Increment }

  invariant nonNegative = count >= 0
}
