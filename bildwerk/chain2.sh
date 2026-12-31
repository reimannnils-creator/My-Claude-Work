cd /home/claude/own; . ./env.sh
while pgrep -f "train_diff.py" >/dev/null; do sleep 3; done
python3 train_fox.py 32 > fox.log 2>&1
python3 train_rs.py 85 rs > rs.log 2>&1
