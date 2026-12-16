#!/bin/bash
# usage: up.sh <id> <slotISO>
cd /home/user/My-Claude-Work/thistown
export ZERNIO_API_KEY=$(grep -o 'sk_[0-9a-f]\{64\}' /root/.claude/projects/-home-user-My-Claude-Work/781f6d87-0fde-52f0-a292-fa2103559cad.jsonl | head -1)
python3 -c "import json,sys;d=json.load(open('out/$1/qc.json'));sys.exit(1 if d['problems'] else 0)" || { echo "QC PROBLEMS $1"; exit 1; }
python3 tools/zernio.py upload out/$1/final.mp4 out/$1/meta.json --thumb out/$1/thumb.jpg --at $2 > /tmp/up_$1.log 2>&1
ID=$(python3 - <<PY
import sys; sys.path.insert(0,'tools')
import zernio
import json
t=json.load(open('out/$1/meta.json'))['title']
ps=zernio.api('GET','/posts',params={'limit':40}).json()['posts']
print(next(x['_id'] for x in ps if (x.get('title') or x.get('content') or '').startswith(t[:50])))
PY
)
python3 tools/slots.py record out/$1/meta.json $ID $2
