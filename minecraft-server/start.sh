#!/usr/bin/env bash
# Startet den Minecraft-Server (Java 25 erforderlich, Version 26.3)
cd "$(dirname "$0")"
JAVA="${JAVA:-/opt/jdk25/bin/java}"
exec "$JAVA" -Xms1G -Xmx2G -jar server.jar --nogui
