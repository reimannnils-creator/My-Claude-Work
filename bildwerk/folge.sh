while kill -0 8206 2>/dev/null; do sleep 5; done
cp fox.pt fox_v1.pt; cp fox.pt fox_runde1.pt
echo "exec python3 train_fox.py 170" > auftraege/fox2.sh
