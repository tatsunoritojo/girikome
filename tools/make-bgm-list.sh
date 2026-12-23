#!/bin/sh
# ギリギリコメット : bgm/ に置いた mp3 を、ゲームで鳴らせる形にする
#
#   使い方:  sh girikome/tools/make-bgm-list.sh
#
#   bgm/list.js に一覧を書き、ダブルクリックで開いたゲームからも読めるように、mp3 を文字に直した .js を作る。
#   曲は自分でサイトから取り、bgm/graze-a.mp3 のような名前で置く（-b も置くと、ゲーム中に F2 → 7 で聞きくらべ）
#     graze = タイトルと1面   fall = 2面   dark = 3面   giant = 5面   end = エンディング
#     作者の表示は、bgm/graze-a.txt に「作者|曲名|URL|ライセンス」と1行で書く
#     光の点滅が曲とずれるときは、同じ行のうしろに「|150」のようにテンポを足す（自動の判定より優先される）

set -u
export LC_ALL=C
CDPATH= cd -- "$(dirname -- "$0")/.." || exit 1

SLOTS='graze fall dark giant end'
say() { printf '%s\n' "$*"; }

clean() { printf '%s' "$1" | tr -d '"\\<>\r\n'; }
{
  printf '/* 外の曲の一覧。tools/make-bgm-list.sh が毎回作り直すので、直すときは bgm/ の .txt のほうを直す */\n'
  printf 'window.GK=window.GK||{};GK.BGM={\n'
  for s in $SLOTS; do
    printf '  %s:[' "$s"
    for k in a b; do
      [ -s "bgm/$s-$k.mp3" ] || continue
      by=''; ti=''; u=''; l=''; b=''
      [ -s "bgm/$s-$k.txt" ] && IFS='|' read -r by ti u l b < "bgm/$s-$k.txt"
      b=$(clean "$b")
      case $b in
        ''|.*|*[!0-9.]*|*.*.*) b='' ;;
        *) b=",bpm:$b" ;;
      esac
      printf '{f:"%s",t:"%s",by:"%s",u:"%s",l:"%s"%s},' "$s-$k" "$(clean "$ti")" "$(clean "$by")" "$(clean "$u")" "$(clean "$l")" "$b"
    done
    printf '],\n'
  done
  printf '};\n'
} > bgm/list.js

say '― できあがり'
total=0
for s in $SLOTS; do
  for k in a b; do
    o="bgm/$s-$k"
    [ -s "$o.mp3" ] || continue
    total=$((total + 1))
    { printf '(GK.BGMDATA=GK.BGMDATA||{})["%s"]="' "$s-$k"; base64 < "$o.mp3" | tr -d '\r\n'; printf '";\n'; } > "$o.js"
    if [ -s "$o.txt" ]; then who=$(cut -d '|' -f 1,2 "$o.txt"); else who="作者の表示なし（${o}.txt に書けます）"; fi
    kb=$(wc -c < "$o.mp3"); kb=$((kb / 1024))
    sec=$(afinfo "$o.mp3" 2>/dev/null | awk '/estimated duration/ { printf "%d", $3; exit }')
    say "  $s-$k  ${who}  ${kb}KB  ${sec:-?}秒"
  done
done
if [ "$total" -gt 0 ]; then
  say "${total} 曲を入れました。ゲームのページを読み込みなおしてください。"
else
  say '曲がありません。bgm/ に mp3 を置いてから実行してください（ゲームは合成した曲で遊べます）。'
fi
