"""Pretends to be Minecraft Bedrock (/connect): answers the bridge's commands like the add-on would,
sends one chat message and waits for the villager's answer.   python tests/fake_minecraft.py [port]"""
import asyncio, json, sys, uuid
import websockets

CTX = {"ok": True, "version": 1,
       "player": {"name": "Nils", "holding": "minecraft:bread", "health": 20, "dimension": "minecraft:overworld"},
       "villager": {"id": "-4294967295", "type": "villager_v2", "name": "Gisela", "profession": "librarian",
                    "profession_de": "Bibliothekar", "village": "taiga", "baby": False, "style": "tief", "distance": 2.3},
       "world": {"time_of_day": 14000, "day": 12, "biome": "taiga", "villagers_nearby": 4, "iron_golems_nearby": 1,
                 "zombies_nearby": 2, "cats_nearby": 0}}


async def main(port):
    seen = []
    async with websockets.connect(f"ws://localhost:{port}") as ws:
        sent_chat = False
        while True:
            msg = json.loads(await asyncio.wait_for(ws.recv(), 120))
            h, b = msg["header"], msg.get("body", {})
            if h.get("messagePurpose") == "subscribe":
                print("subscribe:", b.get("eventName"))
                continue
            line = b.get("commandLine", "")
            seen.append(line)
            print("Befehl:", line[:150])
            status = json.dumps(CTX) if line.startswith("vt:context") else "ok"
            await ws.send(json.dumps({"header": {"version": 1, "requestId": h["requestId"], "messagePurpose": "commandResponse"},
                                      "body": {"statusCode": 0, "statusMessage": status}}))
            if line.startswith("title") and not sent_chat:
                sent_chat = True
                await ws.send(json.dumps({"header": {"version": 1, "requestId": str(uuid.uuid4()), "messagePurpose": "event",
                                                     "eventName": "PlayerMessage"},
                                          "body": {"message": "Hallo Gisela, ist es nachts hier gefährlich?", "sender": "Nils",
                                                   "receiver": "", "type": "chat"}}))
            if line.startswith("vt:say"):
                print("OK – Antwort kam als Sprechblase an.")
                return


asyncio.run(main(int(sys.argv[1]) if len(sys.argv) > 1 else 19131))
