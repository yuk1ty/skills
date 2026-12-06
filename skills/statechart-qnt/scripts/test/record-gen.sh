#!/bin/zsh
# Records the quint corpus: Quint's compile output, then the CLI's TLC outputs.
set -e
cd "$(dirname "$0")"

NODE=~/.local/share/mise/installs/node/26.10.0/bin/node
QUINTDIR=$(mise where npm:@informalsystems/quint@0.35.0)
J25=$(mise where java@temurin-25)
JAR=~/.local/share/mise/installs/http-tla2tools/1.7.4/tla2tools.jar
QUINT=$QUINTDIR/node_modules/@informalsystems/quint/dist/src/cli.js
TESTDIR=$PWD
PATHDIR=$(cd .. && pwd)

for CASE in CounterStart CounterBug CounterDeadlock CounterView CounterBig CounterConst CounterBad; do
  D=quint-corpus/$CASE
  tmp=$(mktemp -d)
  set +e
  env PATH="$J25/bin:$PATH" $NODE $QUINT compile --target tlaplus --out $tmp/gen.json $D/$CASE.qnt > $tmp/gen.raw 2> $tmp/gen.err
  echo "$CASE compile exit=$? tla=$(wc -c < $tmp/gen.raw) json=$(wc -c < $tmp/gen.json)"
  set -e
  cp $tmp/gen.raw $D/$CASE.gen.tla
  cp $tmp/gen.json $D/$CASE.gen.json
  rm -rf $tmp
done
