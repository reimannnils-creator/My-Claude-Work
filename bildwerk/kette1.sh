cd /home/claude/own; . ./env.sh
while pgrep -f "[s]ieb.py" >/dev/null; do sleep 3; done
python3 urteil_gen.py > /tmp/ug.txt 2>&1
python3 urteil.py 0.0357143 > /tmp/uf.txt 2>&1
