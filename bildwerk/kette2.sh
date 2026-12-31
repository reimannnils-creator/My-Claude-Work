cd /home/claude/own; . ./env.sh
while pgrep -f "[k]ette1.sh" >/dev/null; do sleep 3; done
python3 detmess2.py > /tmp/det2.txt 2>&1
