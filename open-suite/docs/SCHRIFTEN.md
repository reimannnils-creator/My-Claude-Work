# Schriften in OpenHarness

Alle Schriften liegen lokal in `harness/web/fonts/` (woff2, auf Latein inkl. Umlaute, ß, €, typografische Zeichen beschränkt). Es werden keine Netzwerkadressen aufgerufen. Standard: **JetBrains Mono**.

| Familie | Art | Quelle | Lizenz |
|---|---|---|---|
| JetBrains Mono | Mono | npm @fontsource/jetbrains-mono 5.3.1 | SIL Open Font License 1.1 |
| Junicode | Serif | npm @typopro/dtp-junicode 3.7.5 (Junicode-Familie als TrueType, hier zu woff2 gewandelt und zugeschnitten; die neueren Junicode-2/3-Dateien ließen sich in dieser Umgebung nicht laden) | SIL Open Font License 1.1 |
| Geist Mono | Mono | npm @fontsource/geist-mono 5.3.1 | SIL Open Font License 1.1 |
| IBM Plex Mono | Mono | npm @fontsource/ibm-plex-mono 5.3.2 | SIL Open Font License 1.1 |
| Fira Code | Mono | npm @fontsource/fira-code 5.3.1 | SIL Open Font License 1.1 |
| Inter | Sans | npm @fontsource/inter 5.3.2 | SIL Open Font License 1.1 |
| Geist | Sans | npm @fontsource/geist-sans 5.3.1 | SIL Open Font License 1.1 |
| IBM Plex Sans | Sans | npm @fontsource/ibm-plex-sans 5.3.1 | SIL Open Font License 1.1 |
| Atkinson Hyperlegible Next | Sans | npm @fontsource/atkinson-hyperlegible-next 5.3.1 | SIL Open Font License 1.1 |
| Space Grotesk | Sans | npm @fontsource/space-grotesk 5.3.1 | SIL Open Font License 1.1 |
| DM Sans | Sans | npm @fontsource/dm-sans 5.3.1 | SIL Open Font License 1.1 |
| Manrope | Sans | npm @fontsource/manrope 5.3.2 | SIL Open Font License 1.1 |
| Source Serif 4 | Serif | npm @fontsource/source-serif-4 5.3.2 | SIL Open Font License 1.1 |
| Newsreader | Serif | npm @fontsource/newsreader 5.3.1 | SIL Open Font License 1.1 |
| Fraunces | Serif | npm @fontsource/fraunces 5.3.2 | SIL Open Font License 1.1 |
| Lora | Serif | npm @fontsource/lora 5.3.1 | SIL Open Font License 1.1 |
| IBM Plex Serif | Serif | npm @fontsource/ibm-plex-serif 5.3.1 | SIL Open Font License 1.1 |

Die Lizenzen der Familien sind jeweils die SIL OFL 1.1 (Quellpakete enthalten die Lizenzdatei). Prüfsummen (SHA-256) der gebündelten Dateien:

```
14425ba9c695763c1547f48a206b7aa60350a33ae23de09f0407877f3fcd89eb  jetbrains-mono-400-normal.woff2
87ddac4a62229787528cf4ac3fa58137b62a9aec364c44fc0f40470bcda9efba  jetbrains-mono-400-italic.woff2
cb182feeed4d798ff6961d3c79f7026279448fca0676438aaecb21f3fc39553a  jetbrains-mono-500-normal.woff2
d0d4e818808f2a0ba39b2b09d1989366f63494e295f003c7ef436697378507e8  jetbrains-mono-700-normal.woff2
2cd42fe8f872ef7e06156fe04338b23fc4ec532e66450c8e931db43473c0306c  jetbrains-mono-700-italic.woff2
3f98383b122fe015a48536cd4a1cda855a201718923ffe74931a01597107b9b5  geist-mono-400-normal.woff2
72971bd4908d3984fa1b1426bb363730e4957e16a0f58bfbca76993095715488  geist-mono-500-normal.woff2
e26f16d6bda234828e574c948d9a5aca1327f83df2b3529a4ebea406ca026d0c  geist-mono-700-normal.woff2
7ced53420784c93cecccb7c27237594f0e41e5a7990581565f0aef8eda9e9d2f  ibm-plex-mono-400-normal.woff2
8d151e9318acda67b8177ea35aa3f9e35f030aaa3c3c09b5028c32891a881548  ibm-plex-mono-400-italic.woff2
6e618344335cc436ffd25deba4f4cb5a60ca6c3a4832e67f236ca43922f74eea  ibm-plex-mono-500-normal.woff2
6409ea2f83985da94a62b576ba4faa8753e3a512e79a6d072acddb8e425e5ba5  ibm-plex-mono-700-normal.woff2
c589fe0bc16b5c298609f6af2ab42a436e9ed5de1bd92ef5199332a7b715cfbc  ibm-plex-mono-700-italic.woff2
6dc9da171ccea71d525379ee1cbf51d143e31acac330a251bb71b3d6060e687c  fira-code-400-normal.woff2
9e4da5ad2c147be02544df5a732d22830a82b1e9800dc06267ba656f5c40f7e9  fira-code-500-normal.woff2
987306692df7c81d1ffa1efc98414dfaae10de5e178cfba8e22e92ad9c872e43  fira-code-700-normal.woff2
8909904ab6c872eb994093482a88a28eca2cd95912d7b6fecd72103b0dc07edc  inter-400-normal.woff2
7ea9d2f1274cebee837f0c6eebb426c18fbb2333a6b6da4d02ec5cf47db7fb8e  inter-400-italic.woff2
f3779f1efccc4bdcdf9c0a02ab95bf6bd092ed09c48c08cedc725889edd1d19f  inter-500-normal.woff2
f9a06e79cd3a2a20951c0f0e28f66dd0e6d3fda73911d640a2125c8fcb78f21a  inter-600-normal.woff2
6f56409fd3d64bb85f7d070bce20749db2d66b6d63cec586cc22d1c761be2491  inter-700-normal.woff2
facd8f930c88e4bf79be48afe46671c9dd72f82cf5f4311acc84a48e616ea169  inter-700-italic.woff2
e6ef6abb39c762ed2259cc814e6f16888c540cd84835962227b56ab2354f27f1  geist-sans-400-normal.woff2
40073e90816315c92e4f4381bd50b6fdc950b22b0dd010a4179046cf588d4f12  geist-sans-500-normal.woff2
9d99fbd791968493fa507ac846de561cee47b00f8100c23cad333b3cb78392d6  geist-sans-600-normal.woff2
3d59addfafec3452d44717aa0a18911d5c3812487ed06af47f2ef27192ea1eed  geist-sans-700-normal.woff2
3b646991d30055a93a4ecc499713d4347953a74a947ecab435ab72070cbdab0e  ibm-plex-sans-400-normal.woff2
6de912e531b6c98084f1b2d5e5a91bad77be4e68bc4e396e43c46fc435e5f3d9  ibm-plex-sans-400-italic.woff2
0717336fb31fcdcde4b8deb3675bb4a0f7f6d484864afcd6751ac29975962203  ibm-plex-sans-500-normal.woff2
8960851d691c054ed38e259bdcf1a6190d157b4203ed5bb32c632a863fb8ec2f  ibm-plex-sans-600-normal.woff2
42e7b0c143c19df9d99fd896e76b48f846edf0902d200bc29796b34d12c33aa7  ibm-plex-sans-700-normal.woff2
3a6a2d7d529a192d52245a69c637c2144aa8e6227ac8a9b21c878939cdc7a7e7  ibm-plex-sans-700-italic.woff2
5cb240a4d99ab7e6fc3a4d4e6d11d89789fdffe9c86a8384000d662c53283f6f  atkinson-hyperlegible-next-400-normal.woff2
59bc0e965694b9409ac2684c6c8d08994f4fee8a474bc63c4653714f8f441435  atkinson-hyperlegible-next-400-italic.woff2
f5243b80fbcabc6756a4f67a2843a581216ecb89019a789335b85c924f05702e  atkinson-hyperlegible-next-500-normal.woff2
0dbe07ed7679407db9d90f747d5ca3bd1b2bb7ccbcbe41c8246cfc6d2c7bc3bc  atkinson-hyperlegible-next-700-normal.woff2
a72f903d445907688cb6d06ad4dc993975b8f65b5126743ff70c75e09c6122b2  atkinson-hyperlegible-next-700-italic.woff2
65fd17fcbd2e2f522940b5f67ead3d23329e02891aa5495e74d11a499c0b0673  space-grotesk-400-normal.woff2
1b1a8131d9edf975d9decee81e2f2bf504812f7a4f498e5500f28a613e22e64c  space-grotesk-500-normal.woff2
35f8aec56cfd5cbfdb03cc68733a54a0b05bb3617ffcd5fd332badc0b045ca55  space-grotesk-700-normal.woff2
4ab51eb2cd7305d177187908d6397474d4520663f6c6e572feb0a64f4fa80006  dm-sans-400-normal.woff2
5da946c1525e99ad130ac74ad021cb4f85a8be57ee167969ce4573bff1d84f10  dm-sans-400-italic.woff2
19bf1984956517c35c2bd35b6cdedac12a21d6fcd3596c614ecdfb88b648909d  dm-sans-500-normal.woff2
35c5efa0e5daa52ee5c6500f5be354bf751fb65c4e49e1d6806c6eb5883e8fe9  dm-sans-700-normal.woff2
7f07b05e2297ea9295c9f93a950b00adf085806f4b7196ce7bf241efdea83387  dm-sans-700-italic.woff2
463fd434ad53bc5796edc5b39081c50c50af11e317ba4fe361bdb5313efbcf4d  manrope-400-normal.woff2
cd98ce1a554099df550ee3dc19f2919b405c3257c378b9787fd8fd99829f2ab5  manrope-500-normal.woff2
37385e2895792faf23d0554ef420b2cd06dd043cb455bf63462e292bcd2eac54  manrope-700-normal.woff2
02194deb92d3975dd30e11a3824a1f1db32b48c93654e60560cb81ce8e7b5f95  source-serif-4-400-normal.woff2
882b7c150c29f29d4f8daae6b8dcae8662aac7f28ca34b34615305154136ecfd  source-serif-4-400-italic.woff2
f2b7e1cf1d277b7608231868135648f8ad8e2b58d8e97ca088bee15dc357bee7  source-serif-4-600-normal.woff2
7691c51bc286a9014db0048277d2c3f2ad0a90b533dc8adfb16cb22a95390d39  source-serif-4-700-normal.woff2
700a80f147fe1cf69dac97c3fe0245efbbff8b46fc41d2d46d6ef0b0a4ab22d8  source-serif-4-700-italic.woff2
e66067814f1c672d33a457e4f4d102c818b481420e2234cf685ebdbf2f443904  newsreader-400-normal.woff2
fa9b900403949d9a723106752a5c8ad2797012a0c9057427b1da2db72d552148  newsreader-400-italic.woff2
5613e2fc8377392c02e8ac9d55014689fb5320a5f2a7be55e8088a314728ac2c  newsreader-500-normal.woff2
8b5c3b65cbda1d79ed371d23df3ef1fe194e590558965cf9942042441480ec61  newsreader-700-normal.woff2
6fdfe19b1241c0882ed6ca7ba6b6d0e5137655756eeba3c568d3e4e2cb0a9a8f  newsreader-700-italic.woff2
e558f39453a9c611908be04294b50dea5f21ae6c49b41c6e47f4115e91f90209  fraunces-400-normal.woff2
ed2efc3595c8a2a1dbf3bab1a287cf3522c42d59e535356a7d4ab5c374a8ff41  fraunces-400-italic.woff2
0464a46b3d2fb1870df9062cea4a24f9c59fbfab59c0bb97d9cae59fe2c97329  fraunces-600-normal.woff2
08ebf8f161a2f6497a5f278cae80a526858b9e1aee3e21009362032d8f0c16fb  fraunces-700-normal.woff2
7dc50bd3be8ae258d8ab4a8fd208745cd2b4f4a1c9fc0bab90d3170124509535  fraunces-700-italic.woff2
ac079950fd9885261c0f73d9e87233f31b5427333ce0eb20e26c119458493c40  lora-400-normal.woff2
723cc14fe86bc9fadb2f5f34efb421d246edb240a18d2a7828d2edc041d79996  lora-400-italic.woff2
03bcdff46fdcba0524c012d0392a5459023955e517d185c95a038e1f1e350523  lora-500-normal.woff2
c05fd5289492ed310ed882259b944ca5287e76e572a65d92d3941f9f44f0342a  lora-700-normal.woff2
5be7722fced443a25698c6f77d12a04a2cffa921771d81f2d6f5516a381f134b  lora-700-italic.woff2
cb2c5eee2c0a43ff30d2365407c7bc8b20e3bd90720a4a64102ba0b328022a02  ibm-plex-serif-400-normal.woff2
d3f861b1ca55e50ca94de4c1756cb0d67c73de615172adf6b5b2078d939c723a  ibm-plex-serif-400-italic.woff2
677082fc2e9ee60701b874fe5983c98ea9fb3b588cc1b02058ff9bf29ea783e4  ibm-plex-serif-500-normal.woff2
886ea167faf6610c3448a7dd058dbe7c7438f710229c9ff52343ef006960939c  ibm-plex-serif-700-normal.woff2
8cf0a1103f7785a0b457568d47467d40f2283c9f743a82a80c77b8acf6e7db47  ibm-plex-serif-700-italic.woff2
d3ac1ee5973bf47c86c201c572b05e9dce438dee0f099dd9c53803087ce14489  junicode-400-normal.woff2
1034adcfd3680ca24103b955751ad1447ab2fab3c107b2b767fe794f4c024ffd  junicode-400-italic.woff2
6fff879083c57d008a761ea58dedd05463720de56f4de1db7c05b682c3a6e1e3  junicode-700-normal.woff2
7a0d400f85c113e5a8a5057d4786dc537ead7324baa810d9a19c0401488f26a9  junicode-700-italic.woff2
```
