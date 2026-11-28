#!/bin/sh
# AWS 서버에서 실행: 깃허브 페이지에 올라간 오목 게임 파일을 /tmp/omok-up/www 로 받아 지문까지 확인한다.
set -e
BASE=https://hangseokemail-spec.github.io/omok
D=/tmp/omok-up/www
rm -rf /tmp/omok-up && mkdir -p $D && cd $D
curl -fsS $BASE/deploy/files.sha256 -o ../files.sha256
n=0
for f in $(awk '{print $2}' ../files.sha256); do
  mkdir -p "$(dirname "$f")"
  curl -fsS "$BASE/$f" -o "$f" || echo "FAIL $f"
  n=$((n+1))
done
echo "받은 파일 $n개"
sha256sum -c --quiet ../files.sha256 && echo FETCH_OK
