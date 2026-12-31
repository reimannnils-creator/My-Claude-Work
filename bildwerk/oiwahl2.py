# Open Images V7 (Fotos CC BY 2.0, Rahmen CC BY 4.0): grosse Einzelmotive je Klasse heraussuchen
import sys,csv,collections,pickle,subprocess
K='''Toy:toy:2600 Doll:doll:900 Teddy bear:teddy:1500 Ball:ball:500 Balloon:balloon:700 Kite:kite:300 Dice:dice:200 Tennis ball:ball:150 Football:ball:250
Mobile phone:phone:2600 Telephone:phone:400 Corded phone:phone:300 Laptop:laptop:1800 Tablet computer:tablet:900 Computer monitor:screen:1200 Television:screen:900 Computer keyboard:keyboard:1200 Computer mouse:computermouse:600 Headphones:headphones:700 Camera:camera:2000 Watch:watch:1500 Clock:clock:900 Alarm clock:clock:300 Wall clock:clock:500 Digital clock:clock:300 Printer:printer:300 Remote control:device:250 Microphone:microphone:400 Ipod:device:400 Calculator:device:200 Home appliance:device:400 Coffeemaker:device:250 Toaster:device:150 Refrigerator:device:300 Washing machine:device:200 Microwave oven:device:200 Mechanical fan:device:250 Sewing machine:device:200 Cassette deck:radio:200
Car:car:3500 Limousine:car:300 Van:van:900 Taxi:car:500 Ambulance:van:200 Truck:truck:1500 Bus:bus:1500 Motorcycle:motorcycle:1800 Bicycle:bicycle:1500 Wheel:wheel:400 Tire:wheel:300 Train:train:1500 Airplane:airplane:1800 Helicopter:helicopter:600 Boat:boat:900 Tank:truck:0 Auto part:engine:500
Building:building:900 House:house:1400 Skyscraper:skyscraper:900 Tower:tower:800 Castle:castle:700 Office building:building:400 Convenience store:shop:400 Lighthouse:lighthouse:500 Street light:streetlight:500 Traffic light:trafficlight:600 Traffic sign:sign:700 Stop sign:sign:400 Fountain:fountain:400 Stairs:stairs:400 Window:window:600 Door:door:700 Sculpture:statue:700 Bench:bench:400 Tree house:house:100 Porch:house:200 Swimming pool:water:400
Chair:chair:1400 Table:table:600 Coffee table:table:300 Couch:sofa:900 Studio couch:sofa:300 Bed:bed:900 Lamp:lamp:900 Light bulb:lamp:400 Lantern:lamp:300 Bookcase:shelf:500 Shelf:shelf:300 Curtain:curtain:200 Pillow:fabric:300 Mirror:room:200 Fireplace:room:300 Kitchen appliance:kitchen:200 Countertop:kitchen:400 Bathtub:bathroom:300 Sink:bathroom:400 Cabinetry:room:300
Bottle:bottle:2000 Wine:wine:300 Wine glass:glass:800 Beer:beer:500 Cocktail:juice:500 Juice:juice:400 Mug:cup:900 Coffee cup:cup:1000 Coffee:coffee:500 Tea:tea:300 Teapot:teapot:500 Kettle:pot:200 Jug:jar:200 Bowl:bowl:700 Plate:plate:300 Vase:vase:700 Flowerpot:vase:500 Houseplant:plant:500 Candle:candle:900 Book:book:1200 Pen:pen:500 Scissors:scissors:300 Coin:coin:400 Box:box:900 Tin can:can:400 Picnic basket:basket:300 Handbag:bag:1100 Backpack:backpack:500 Suitcase:suitcase:400 Briefcase:bag:150 Umbrella:umbrella:500 Glasses:glasses:500 Sunglasses:glasses:600 Goggles:glasses:200 Hat:hat:500 Cowboy hat:hat:150 Footwear:shoe:1600 High heels:shoe:700 Sandal:shoe:300 Boot:boots:600 Shirt:shirt:200 Dress:dress:250 Scarf:fabric:200 Necklace:jewelry:600 Earrings:jewelry:600 Fashion accessory:jewelry:400 Perfume:perfume:400 Cosmetics:cosmetics:500 Lipstick:cosmetics:200 Tool:tool:600 Hammer:hammer:200 Screwdriver:tool:150 Wrench:wrench:200 Knife:knife:300 Kitchen knife:knife:200 Spoon:spoon:400 Fork:fork:300 Frying pan:pot:250 Guitar:guitar:1000 Piano:piano:500 Violin:violin:400 Trumpet:trumpet:200 Saxophone:trumpet:200 Drum:drum:400 Flag:flag:400 Office supplies:pen:300 Picture frame:wall:200 Christmas tree:tree:400 Snowman:snow:300 Tent:fabric:300 Barrel:barrel:0 Binoculars:lens:200 Flashlight:device:200 Helmet:hat:200 Crown:jewelry:150 Tripod:camera:150
Apple:apple:700 Orange:orangefruit:500 Banana:banana:500 Strawberry:strawberry:600 Lemon:lemon:400 Grape:grape:400 Tomato:tomato:600 Bell pepper:pepper:300 Pumpkin:pumpkin:700 Bread:bread:700 Cake:cake:1100 Muffin:cupcake:600 Cookie:cookie:500 Doughnut:donut:400 Pastry:cake:300 Candy:chocolate:300 Ice cream:icecream:700 Pizza:pizza:700 Hamburger:burger:500 Sandwich:burger:300 Cheese:cheese:300 Egg (Food):egg:300 Salad:salad:500 Pasta:pasta:500 Sushi:sushi:400 Fruit:fruit:400 Vegetable:vegetable:300 Pancake:food:200 French fries:food:200 Watermelon:fruit:250 Pineapple:fruit:200 Croissant:bread:200 Carrot:vegetable:200
Dog:dog:3500 Cat:cat:3500 Horse:horse:1500 Cattle:cow:1000 Sheep:sheep:700 Goat:goat:500 Pig:pig:700 Mule:donkey:300 Chicken:chicken:900 Rabbit:rabbit:500 Hamster:mouse:300 Mouse:mouse:250 Hedgehog:hedgehog:250 Raccoon:raccoon:250 Otter:otter:300 Panda:panda:300 Red panda:raccoon:0 Koala:animal:300 Lion:lion:700 Tiger:tiger:900 Leopard:leopard:500 Cheetah:leopard:400 Jaguar (Animal):leopard:150 Elephant:elephant:800 Giraffe:giraffe:700 Zebra:zebra:600 Rhinoceros:rhino:300 Hippopotamus:hippo:200 Camel:camel:400 Monkey:monkey:900 Kangaroo:kangaroo:300 Bear:bear:300 Brown bear:bear:500 Polar bear:bear:400 Deer:deer:700 Antelope:antelope:300 Squirrel:squirrel:600 Fox:fox:0 Eagle:eagle:500 Owl:owl:700 Falcon:hawk:300 Duck:duck:700 Swan:swan:500 Goose:goose:400 Penguin:penguin:500 Ostrich:ostrich:300 Parrot:parrot:600 Woodpecker:woodpecker:250 Raven:crow:250 Turkey:turkey:250 Sparrow:bird:300 Blue jay:bird:200 Tortoise:turtle:300 Sea turtle:turtle:400 Turtle:turtle:300 Crocodile:crocodile:400 Lizard:lizard:500 Snake:snake:300 Frog:frog:500 Fish:fish:700 Goldfish:fish:200 Shark:shark:400 Dolphin:dolphin:300 Whale:whale:200 Harbor seal:seal:200 Sea lion:seal:200 Jellyfish:jellyfish:500 Starfish:starfish:200 Crab:crab:300 Snail:snail:300 Ladybug:ladybug:300 Beetle:ladybug:200 Butterfly:butterfly:900 Bee:bee:500 Dragonfly:dragonfly:400 Spider:spider:300
Flower:flower:700 Rose:flower:800 Common sunflower:flower:400 Lily:flower:200 Mushroom:mushroom:500'''
import re
KL={}
for a,b,c in re.findall(r'([A-Z][^:]*?):([a-z]+):(\d+)',K):
    if int(c):KL[a.strip()]=(b,int(c))
if __name__=='__main__':
    from voc import I
    print(len(KL),sum(c for _,c in KL.values()),[b for b,_ in KL.values() if b not in I]);N={};
    for l in open('oi/cls.csv'):
        m,n=l.rstrip('\n').split(',',1);N[m]=n.strip('"')
    fehl=[k for k in KL if k not in N.values()];print('unbekannt',fehl)
    MENSCH={'Person','Man','Woman','Boy','Girl','Human face','Human head','Human body','Human hand','Human arm','Human leg','Human hair','Human eye'}
    B=collections.defaultdict(list);P=collections.defaultdict(float);p=subprocess.Popen(['curl','-s','https://storage.googleapis.com/openimages/v6/oidv6-train-annotations-bbox.csv'],stdout=subprocess.PIPE,bufsize=1<<22,text=True);next(p.stdout);n=0
    for l in p.stdout:
        f=l.split(',');n+=1;k=N.get(f[2])
        if k in MENSCH:
            a=(float(f[5])-float(f[4]))*(float(f[7])-float(f[6]))
            if a>P[f[0]]:P[f[0]]=a
            continue
        if k not in KL:continue
        x0,x1,y0,y1=map(float,f[4:8]);a=(x1-x0)*(y1-y0)
        if a<.05 or f[10]=='1' or f[11]=='1' or f[12][:1]=='1':continue       # Gruppe, Zeichnung, von innen
        B[f[0]].append((k,round(x0,3),round(x1,3),round(y0,3),round(y1,3),int(f[9]=='1')))
    print(n,'Rahmen',len(B),'Bilder',flush=True);L=collections.defaultdict(list)
    for i,b in B.items():
        if P.get(i,0)>.035:continue
        b.sort(key=lambda r:-(r[2]-r[1])*(r[4]-r[3]))
        for r in b[:3]:
            a=(r[2]-r[1])*(r[4]-r[3])
            if a>.085 and not(r[5] and a<.35):L[r[0]].append((i,b))
    import random;random.seed(2);W={};ALT=pickle.load(open('oi/wahl.pkl','rb'))
    for k in sorted(KL,key=lambda k:len(L[k])):
        q=[x for x in L[k] if x[0] not in W and x[0] not in ALT];random.shuffle(q)
        for i,b in q[:int(KL[k][1]*2.4)]:W[i]=(k,b)
    pickle.dump(W,open('oi/wahl2.pkl','wb'));print(len(W),)
