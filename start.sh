#!/bin/bash
# Script de lancement rapide pour l'Outil de Carte Conceptuelle Géopolitique

cd "$(dirname "$0")"

echo "=========================================================="
echo "  🕸️  Générateur de Carte Conceptuelle Géopolitique (Novak)"
echo "  Modélisation en Système Fermé • DeepSeek AI"
echo "=========================================================="
echo ""
echo "🚀 Démarrage du serveur local sur http://localhost:8080 ..."

# Ouvrir le navigateur automatiquement sur macOS
python3 server.py &
SERVER_PID=$!

sleep 1
which open > /dev/null && open "http://localhost:8080"

echo "Application accessible sur : http://localhost:8080"
echo "Appuyez sur Ctrl+C pour arrêter le serveur."

wait $SERVER_PID
