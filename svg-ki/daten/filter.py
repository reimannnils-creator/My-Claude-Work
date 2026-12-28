"""Gemeinsame Ausschlusslisten: Marken, fremde Figuren, echte Personen, Unpassendes."""
import re

# breit gefasst: lieber ein paar harmlose Icons zu viel weg, es gibt genug
UNPASSEND = re.compile(r'\b(sex\w*|nude\w*|naked|porn\w*|erotic\w*|penis|vagina|genital\w*|boobs?|breasts?|tits|nipple\w*|bikini|lingerie|underwear|panties|bdsm|fetish\w*|kamasutra|hentai|orgasm\w*|'
    r'condoms?|contracepti\w*|viagra|strip(per|tease|club)\w*|prostitut\w*|brothel|intercourse|masturbat\w*|sperm|semen|dildo\w*|topless|pole ?danc\w*|'
    r'nazi\w*|swastika|hitler|kkk|ku klux|isis|jihad\w*|terroris\w*|behead\w*|gore|suicid\w*|self.?harm|hanging|noose|execution|torture|lynch\w*|massacre|'
    r'weed|marijuana|cannabis|ganja|bong|cocaine|heroin|hashish|meth|drug dealer|'
    r'ass|butt|buttocks|fuck\w*|shit\w*|bitch\w*|cunt|dick|cock)\b', re.I)

FIGUREN = re.compile(r'\b(disney|pixar|marvel|dc comics|mickey|minnie|donald duck|goofy|pokemon|pok[eé]mon|pikachu|mario|luigi|sonic|simpsons?|homer|spongebob|batman|superman|spider.?man|wonder woman|joker|harley quinn|'
    r'avengers?|hulk|iron ?man|captain america|deadpool|wolverine|star ?wars|jedi|sith|yoda|darth|vader|mandalorian|stormtrooper|r2.?d2|c.?3po|chewbacca|skywalker|harry potter|hogwarts|gandalf|frodo|'
    r'hobbit|lord of the rings|game of thrones|walking dead|breaking bad|stranger things|doctor who|star trek|spock|naruto|sasuke|goku|dragon ?ball|one piece|luffy|anime|manga|totoro|hello kitty|kuromi|barbie|'
    r'smurfs?|winnie|pooh|tigger|bugs bunny|looney|tom and jerry|shrek|minions?|elsa|olaf|toy story|lightyear|nemo|simba|lion king|aladdin|snow white|cinderella|paw patrol|peppa|teletubbies|sesame street|elmo|muppets?|'
    r'garfield|snoopy|lego|minecraft|fortnite|zelda|kirby|pac.?man|among us|angry birds|transformers|power rangers|ninja turtles|ghostbusters|terminator|james bond|sherlock holmes|sopranos|tv series|movie character|'
    r'superheros?|superheroes|famous|celebrit\w*|president|trump|obama|biden|putin|einstein|marilyn monroe|elvis|michael jackson|mona lisa|caricature)\b', re.I)

MARKEN = set(('facebook twitter instagram whatsapp youtube google microsoft tiktok linkedin github gitlab netflix paypal visa mastercard android linux docker adobe chrome firefox reddit discord telegram skype snapchat '
    'pinterest spotify ibm nvidia aws openai claude chatgpt playstation xbox nintendo disney nike adidas puma reebok gucci chanel prada rolex tesla ferrari lamborghini porsche bmw mercedes audi volkswagen toyota honda '
    'hyundai mazda nissan ford chevrolet harley coca cola pepsi starbucks mcdonalds burger king kfc subway dominos ikea zara amazon ebay alibaba aliexpress etsy airbnb uber lyft booking expedia tripadvisor '
    'samsung huawei xiaomi sony panasonic philips siemens bosch intel amd qualcomm cisco oracle salesforce slack zoom dropbox onedrive icloud wordpress shopify wix squarespace figma sketchapp invision dribbble behance '
    'vimeo twitch steam epic blizzard roblox wechat weibo baidu yandex yahoo bing duckduckgo opera safari edge brave ubuntu debian fedora centos redhat windows apple ios macos kubernetes jenkins jira confluence trello asana '
    'stripe venmo klarna sofort bitly tumblr flickr medium quora stackoverflow soundcloud shazam deezer tidal hulu hbo paramount peacock vodafone telekom verizon att tmobile orange shell bp esso total dhl fedex ups hermes '
    'lufthansa emirates ryanair easyjet lego mattel hasbro marlboro heineken budweiser corona redbull monster nestle nutella oreo kellogg unilever loreal nivea gillette colgate').split()) - {'orange', 'edge', 'total', 'monster', 'corona', 'king', 'subway', 'shell', 'opera', 'medium', 'sofort', 'steam', 'brave', 'tidal', 'hermes', 'att'}
PAKET = re.compile(r'(movie|tv-|series|film|anime|manga|cartoon|character|superhero|hero|celebrit|famous|brand|logo|social|halloween-costume|politic|adult|valentine-adult)', re.I)
LOGOWORT = re.compile(r'\b(logos?|logotype|brand(ing)? (mark|name)|trademark)\b', re.I)

def marke(titel):
    return any(w in MARKEN for w in re.findall(r'[a-z0-9]+', titel.lower()))

def erlaubt(titel, tags=(), paket=''):
    alles = titel + ' | ' + ' | '.join(tags)
    return not (UNPASSEND.search(alles) or UNPASSEND.search(paket.replace('-', ' ')) or FIGUREN.search(alles) or FIGUREN.search(paket.replace('-', ' ')) or PAKET.search(paket) or LOGOWORT.search(titel) or marke(titel) or any(t.lower() in MARKEN for t in tags))
