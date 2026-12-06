module CounterBad {
  var count: int

  action init = count' = 0

  action step = any {
    count' = count + 1,
  }

  invariant nonNegative = count >= 0
