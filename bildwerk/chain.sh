cd /home/claude/own; . ./env.sh
TOTAL=235 FLAT=.35 python3 train_diff.py 235 64 diff > diff.log 2>&1
python3 train_fox.py 32 > fox.log 2>&1
python3 train_rs.py 85 rs > rs.log 2>&1
