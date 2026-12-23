#!/bin/sh
# ギリギリコメット : フリー素材の曲を取ってきて、ゲームで鳴らせる形にする
#
#   使い方:  sh girikome/tools/get-bgm.sh
#
#   1. 魔王魂（https://maou.audio/）の、面に合う分類のページから2曲ずつ取る（-a と -b。ゲーム中に F2 → 7 で聞きくらべ）
#   2. 取れなかった面は incompetech（Kevin MacLeod、https://incompetech.com/）の曲で埋める
#   3. ダブルクリックで開いたゲームからも読めるように、mp3 を文字に直した .js を作り、bgm/list.js に一覧を書く
#
#   もう一度実行すると、足りない曲だけを取り、一覧を作り直す。取り直したい曲は、その mp3 を消してから実行する。
#
#   自分で選んだ曲を使うとき:  bgm/graze-a.mp3 のような名前で置いてから実行する
#     graze = タイトルと1面   fall = 2面   dark = 3面   giant = 5面   end = エンディング
#     作者の表示は、bgm/graze-a.txt に「作者|曲名|URL|ライセンス」と1行で書く
#     光の点滅が曲とずれるときは、同じ行のうしろに「|150」のようにテンポを足す（自動の判定より優先される）

set -u
export LC_ALL=C
CDPATH= cd -- "$(dirname -- "$0")/.." || exit 1

SITE=https://maou.audio
KM=https://incompetech.com/music/royalty-free
S=tools/_site                      # 見に行ったページの控え（うまく取れなかったときに、原因を調べるため）
SLOTS='graze fall dark giant end'
mkdir -p bgm "$S" || exit 1

say() { printf '%s\n' "$*"; }

# ページを1つ保存する。開けたら成功
page() {   # URL  保存先
  code=$(curl -gsSL --proto '=https' --proto-redir '=https' --max-time 40 -o "$2" -w '%{http_code}' "$1") || code=000
  sleep 1
  [ "$code" = 200 ] && [ -s "$2" ] && return 0
  say "  開けませんでした（${code}） $1"
  rm -f "$2"
  return 1
}

# ページの中の、魔王魂の URL を出てきた順に1行ずつ
urls() {
  sed 's#\\/#/#g' "$1" | tr "\"'()<> " '\n\n\n\n\n\n\n' \
    | sed -e 's#^//#https://#' -e "s#^/#${SITE}/#" -e 's#^http://#https://#' \
    | grep -E '^https://([a-z0-9-]+\.)*maou\.audio/' | awk '!seen[$0]++'
}
mp3s() { urls "$1" | sed 's/[?#].*$//' | grep -E '\.mp3$' | awk '!seen[$0]++'; }

# 曲を1つ取る。エラーのページを曲と間違えないように、中身の先頭で確かめる
song() {   # URL  保存先（.mp3 を除く）  リンクのあったページ
  if ! curl -gsSfL --proto '=https' --proto-redir '=https' --max-time 180 --max-filesize 60000000 -e "$3" -o "$2.part" "$1"; then
    rm -f "$2.part"; say "  取れませんでした $1"; return 1
  fi
  sleep 1
  case $(head -c 3 "$2.part" | od -An -tx1 | tr -d ' \n') in
    494433|fff*|ffe*) mv "$2.part" "$2.mp3" ;;
    *) rm -f "$2.part"; say "  mp3 ではありませんでした $1"; return 1 ;;
  esac
}

# 分類のページの場所。まずトップページのリンクから探し、無ければ予想の場所
category() {   # 目じるしの言葉（空白区切り）  予想の場所
  if [ -s "$S/home.html" ]; then
    for w in $1; do
      u=$(urls "$S/home.html" | grep -E "/category/.*$w" | head -n 1)
      [ -n "$u" ] && { say "$u"; return 0; }
    done
  fi
  say "$SITE/category/$2/"
}

slot() {   # 面  目じるしの言葉  予想の場所
  s=$1
  [ -s "bgm/$s-a.mp3" ] && [ -s "bgm/$s-b.mp3" ] && return 0
  list="$S/$s.list"; : > "$list"
  from=$(category "$2" "$3")
  if page "$from" "$S/$s.html"; then
    mp3s "$S/$s.html" > "$list"
    if [ ! -s "$list" ]; then      # 一覧に曲そのものが無ければ、曲ごとのページを2つ見る
      w=$(printf '%s' "$2" | tr ' ' '|')
      urls "$S/$s.html" | grep -v '/category/' | grep -E "^${SITE}/[a-z0-9_/-]*(${w})[a-z0-9_-]*/?\$" | head -n 2 > "$S/$s.posts"
      n=0
      while read -r q; do
        n=$((n + 1))
        page "$q" "$S/$s-$n.html" && mp3s "$S/$s-$n.html" | head -n 1 >> "$list"
      done < "$S/$s.posts"
    fi
  fi
  say "  ${s}: $(grep -c . "$list") 曲 見つかりました（${from}）"
  n=0
  for k in a b; do
    n=$((n + 1)); o="bgm/$s-$k"
    [ -s "$o.mp3" ] && continue
    q=$(sed -n "${n}p" "$list")
    [ -n "$q" ] || continue
    t=$(basename "$q" .mp3 | sed -e 's/^maou_//' -e 's/^bgm_//' -e 's/[^A-Za-z0-9_-]//g')
    song "$q" "$o" "$from" && printf '魔王魂|%s|%s/|%s\n' "$t" "$SITE" "$LIC" > "$o.txt"
  done
}

km() {   # 面  URL の中の曲名  曲名
  [ -s "bgm/$1-a.mp3" ] && return 0
  song "$KM/mp3-royaltyfree/$2.mp3" "bgm/$1-a" "$KM/" && printf 'Kevin MacLeod|%s|https://incompetech.com/|%s\n' "$3" "$KLIC" > "bgm/$1-a.txt"
}

# ───────── 1. 魔王魂 ─────────
say '― 魔王魂を見ています'
LIC=''
if page "$SITE/" "$S/home.html"; then
  r=$(awk 'BEGIN { RS = "<" } /^a / && /規約/ { if (match($0, /href="[^"]+"/)) { print substr($0, RSTART + 6, RLENGTH - 7); exit } }' "$S/home.html")
  case $r in
    https://maou.audio/*) ;;
    /[!/]*) r="$SITE$r" ;;
    *) r="$SITE/rule/" ;;
  esac
  if page "$r" "$S/rule.html"; then
    grep -qE 'creativecommons\.org/licenses/by/4\.0|CC[ -]?BY ?4\.0' "$S/rule.html" && LIC='CC BY 4.0'
    say "― 利用規約の、曲の使い方に関わる所（${r}）"
    sed -e 's/<[^>]*>//g' -e 's/^[[:space:]]*//' "$S/rule.html" | grep -E '表記|商用|再配布|クリエイティブ|クレジット' | grep -v '[{}]' | awk '!seen[$0]++' | head -n 8
  fi
fi
slot graze 'neorock' 'bgm/bgm-neorock'
slot fall 'cyber' 'bgm/bgm-cyber'
slot dark 'dangeon dungeon' 'game/game-dangeon'
slot giant 'lastboss boss' 'game/game-lastboss'
slot end 'piano healing' 'bgm/bgm-piano'

# ───────── 2. 取れなかった面を埋める ─────────
lack=''
for s in $SLOTS; do [ -s "bgm/$s-a.mp3" ] || lack="$lack $s"; done
if [ -n "$lack" ]; then
  say "― 足りない面（${lack} ）を incompetech で埋めます"
  KLIC=''
  page "$KM/licenses/" "$S/km.html" && grep -qE 'creativecommons\.org/licenses/by/4\.0' "$S/km.html" && KLIC='CC BY 4.0'
  km graze Exhilarate 'Exhilarate'
  km fall Voltaic 'Voltaic'
  km dark Crypto 'Crypto'
  km giant Five%20Armies 'Five Armies'
  km end Bright%20Wish 'Bright Wish'
fi

# ───────── 3. ゲームで読める形にする ─────────
clean() { printf '%s' "$1" | tr -d '"\\<>\r\n'; }
{
  printf '/* 外の曲の一覧。tools/get-bgm.sh が毎回作り直すので、直すときは bgm/ の .txt のほうを直す */\n'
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
  say '1曲も取れませんでした。上の表示を Claude に見せてください（ゲームは、いままでの曲のまま遊べます）。'
fi
