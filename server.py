#!/usr/bin/env python3
"""
Serveur HTTP local et proxy pour l'API DeepSeek
Permet de générer des cartes conceptuelles systémiques fermées sans problème de CORS.
"""

import http.server
import socketserver
import json
import urllib.request
import urllib.error
import os
import re
import sys

PORT = 8080
DEFAULT_API_KEY = os.environ.get("DEEPSEEK_API_KEY", "")
DEEPSEEK_API_URL = "https://api.deepseek.com/chat/completions"

SYSTEM_PROMPT = """Tu es un expert mondial en cartographie conceptuelle de Joseph Novak et en analyse systémique géopolitique / stratégique.
Ta mission est de construire une VRAIE CARTE CONCEPTUELLE FORMELLE (et NON une carte mentale / mind map).

RAPPEL FONDAMENTAL DES DIFFÉRENCES :
1. Une carte conceptuelle est un SYSTÈME FERMÉ hautement interconnecté.
2. Ce n'est PAS un arbre hiérarchique avec des branches ouvertes, ni un diagramme en étoile.
3. Chaque lien doit être orienté (source -> cible) et PORTER UN VERBE OU UNE LOCUTION VERBALE PRÉCISE (ex: "contrôle", "dépend de", "accentue", "finance", "verrouille", "menace", "contourne", "alimente", "sanctionne").
4. L'association [Source] + [Verbe/Étiquette] + [Cible] DOIT FORMER UNE PROPOSITION SÉMANTIQUE COMPLÈTE compréhensible en langage naturel.
5. Le graphe DOIT contenir des boucles de rétroaction (feedback loops / cycles fermés) et des liens transversaux (crosslinks) reliant des sous-ensembles différents.
6. TOUS les nœuds doivent être connectés (aucun nœud orphelin, chaque nœud doit avoir au moins 2 relations entrantes ou sortantes).

EXIGENCE STRICTE DE QUANTITÉ :
- Tu DOIS générer AU MOINS 30 CONCEPTS (entre 30 et 42 concepts clés).
- Tu DOIS générer AU MOINS 45 À 65 PROPOSITIONS/RELATIONS ORIENTÉES.

CATÉGORIES DE CONCEPTS À UTILISER (champ "category") :
- "Acteur" (États, coalitions, firmes, milices, ONG)
- "Espace" (Détroits, mers, corridors, territoires contestés, frontières)
- "Ressource" (Pétrole, gaz, puces électroniques, eau, terres rares, devises)
- "Tension" (Guerres, embargos, crises diplomatiques, piraterie, blocus)
- "Institution" (Traités, alliances, organisations internationales, accords)
- "Enjeu" (Souveraineté, dépendance énergétique, dissuasion, hégémonie)

RÉPONDS STRICTEMENT EN JSON VALIDE respectant ce schéma exact :
{
  "topic": "Sujet fourni",
  "summary": "Brève synthèse systémique du réseau (2-3 phrases)",
  "nodes": [
    {
      "id": "c1",
      "label": "Libellé court du concept (2-4 mots)",
      "category": "Acteur | Espace | Ressource | Tension | Institution | Enjeu",
      "description": "Courte définition ou rôle systémique précis"
    }
  ],
  "edges": [
    {
      "source": "c1",
      "target": "c2",
      "label": "verbe de liaison actif (ex: contrôle)",
      "type": "causal | conflictuel | cooperatif | flux | controle"
    }
  ]
}
"""

def extract_json_object(raw_text):
    """Extrait un objet JSON valide depuis du texte brut ou du markdown."""
    if not raw_text:
        return None
    
    text = raw_text.strip()
    # 1. Essai direct
    try:
        return json.loads(text)
    except Exception:
        pass

    # 2. Chercher dans un bloc de code ```json ... ```
    code_match = re.search(r'```(?:json)?\s*(\{.*?\})\s*```', text, re.DOTALL)
    if code_match:
        try:
            return json.loads(code_match.group(1))
        except Exception:
            pass

    # 3. Chercher l'objet JSON le plus large entre premier { et dernier }
    start = text.find('{')
    end = text.rfind('}')
    if start != -1 and end != -1 and end > start:
        candidate = text[start:end+1]
        try:
            return json.loads(candidate)
        except Exception:
            pass

    return None


class ConceptMapHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Permettre CORS pour développement local fluide
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.end_headers()

    def do_GET(self):
        if self.path == '/api/ping':
            self.handle_ping()
        else:
            super().do_GET()

    def do_POST(self):
        if self.path == '/api/generate':
            self.handle_generate()
        elif self.path == '/api/ping':
            self.handle_ping()
        else:
            self.send_error(404, "Endpoint non trouvé")

    def handle_ping(self):
        self.send_response(200)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.end_headers()
        self.wfile.write(json.dumps({"status": "ok", "message": "Serveur opérationnel"}).encode('utf-8'))

    def call_deepseek(self, model, user_content, api_key):
        """Appel direct à l'API DeepSeek avec max_tokens élevé"""
        payload = {
            "model": model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_content}
            ],
            "response_format": {"type": "json_object"},
            "max_tokens": 8000,
            "temperature": 0.2
        }

        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}"
        }

        req = urllib.request.Request(
            DEEPSEEK_API_URL,
            data=json.dumps(payload).encode('utf-8'),
            headers=headers,
            method='POST'
        )

        with urllib.request.urlopen(req, timeout=120) as response:
            resp_bytes = response.read()
            ds_result = json.loads(resp_bytes.decode('utf-8'))

            choice = ds_result.get('choices', [{}])[0]
            message = choice.get('message', {})
            content = message.get('content') or ""
            reasoning = message.get('reasoning_content') or ""

            return content, reasoning

    def handle_generate(self):
        content_length = int(self.headers.get('Content-Length', 0))
        post_data = self.rfile.read(content_length)

        try:
            req_json = json.loads(post_data.decode('utf-8'))
        except Exception as e:
            self.send_json_error(400, f"Payload JSON invalide : {str(e)}")
            return

        topic = req_json.get('topic', '').strip()
        if not topic:
            self.send_json_error(400, "Le sujet ('topic') est obligatoire.")
            return

        api_key = req_json.get('apiKey', '').strip() or DEFAULT_API_KEY
        requested_model = req_json.get('model', 'deepseek-chat').strip()
        min_nodes = int(req_json.get('minNodes', 30))

        user_content = f"""Génère la carte conceptuelle systémique complète et fermée sur le sujet : "{topic}".
IMPORTANT : 
- Il te faut AU MOINS {min_nodes} concepts distincts (nœuds) et au moins {int(min_nodes * 1.5)} relations orientées étiquetées.
- Vérifie que le système est fermé : interconnecte les différents sous-groupes avec des liens croisés et des boucles de rétroaction.
- Formule chaque étiquette de flèche comme un verbe/prédicat actif clair en français.
- Renvoie UNIQUEMENT l'objet JSON sans texte additionnel."""

        # Essayer le modèle demandé
        models_to_try = [requested_model]
        if requested_model != 'deepseek-chat':
            models_to_try.append('deepseek-chat')

        last_error = ""
        for current_model in models_to_try:
            try:
                content, reasoning = self.call_deepseek(current_model, user_content, api_key)
                
                # Tenter d'extraire le JSON
                graph_data = extract_json_object(content)
                if not graph_data and reasoning:
                    graph_data = extract_json_object(reasoning)

                if graph_data and isinstance(graph_data, dict) and "nodes" in graph_data:
                    enriched = self.validate_and_enrich_graph(graph_data, topic)
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json; charset=utf-8')
                    self.end_headers()
                    self.wfile.write(json.dumps({
                        "success": True,
                        "model_used": current_model,
                        "data": enriched
                    }).encode('utf-8'))
                    return
                else:
                    last_error = f"Réponse non analysable en JSON pour {current_model}."

            except urllib.error.HTTPError as e:
                err_text = e.read().decode('utf-8', errors='ignore')
                last_error = f"Erreur API ({e.code}): {err_text}"
            except Exception as e:
                last_error = f"Erreur d'exécution ({current_model}): {str(e)}"

        self.send_json_error(500, f"Échec de génération : {last_error}")

    def validate_and_enrich_graph(self, data, default_topic):
        """Valide la structure et calcule des métriques de système fermé"""
        nodes = data.get("nodes", [])
        edges = data.get("edges", [])

        # S'assurer que chaque nœud a un id, un label et une catégorie
        node_ids = set()
        cleaned_nodes = []
        for i, n in enumerate(nodes):
            nid = str(n.get("id") or f"c_{i+1}")
            label = str(n.get("label") or nid).strip()
            cat = str(n.get("category") or "Enjeu").strip()
            desc = str(n.get("description") or "").strip()
            node_ids.add(nid)
            cleaned_nodes.append({
                "id": nid,
                "label": label,
                "category": cat,
                "description": desc
            })

        # Nettoyage des arêtes
        cleaned_edges = []
        edge_set = set()
        in_degree = {nid: 0 for nid in node_ids}
        out_degree = {nid: 0 for nid in node_ids}

        for e in edges:
            src = str(e.get("source") or e.get("from") or "")
            tgt = str(e.get("target") or e.get("to") or "")
            lbl = str(e.get("label") or e.get("relation") or "lié à").strip()
            rel_type = str(e.get("type") or "flux").strip()

            if src in node_ids and tgt in node_ids and src != tgt:
                pair = (src, tgt, lbl)
                if pair not in edge_set:
                    edge_set.add(pair)
                    cleaned_edges.append({
                        "source": src,
                        "target": tgt,
                        "label": lbl,
                        "type": rel_type
                    })
                    out_degree[src] = out_degree.get(src, 0) + 1
                    in_degree[tgt] = in_degree.get(tgt, 0) + 1

        # Calcul des métriques systémiques
        total_nodes = len(cleaned_nodes)
        total_edges = len(cleaned_edges)
        isolated_nodes = [nid for nid in node_ids if (in_degree.get(nid, 0) + out_degree.get(nid, 0)) == 0]

        # Détection des boucles fermées simples (A -> B et B -> A)
        adj = {}
        for e in cleaned_edges:
            adj.setdefault(e["source"], set()).add(e["target"])

        cycles_count = 0
        for s in adj:
            for t in adj[s]:
                if s in adj.get(t, set()) and s < t:
                    cycles_count += 1

        return {
            "topic": data.get("topic") or default_topic,
            "summary": data.get("summary") or "Système géopolitique modélisé sous forme de carte conceptuelle.",
            "nodes": cleaned_nodes,
            "edges": cleaned_edges,
            "metrics": {
                "totalNodes": total_nodes,
                "totalEdges": total_edges,
                "density": round(total_edges / (total_nodes * (total_nodes - 1)), 3) if total_nodes > 1 else 0,
                "feedbackLoops": cycles_count,
                "isolatedNodes": len(isolated_nodes)
            }
        }

    def send_json_error(self, code, message):
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.end_headers()
        self.wfile.write(json.dumps({"success": False, "error": message}).encode('utf-8'))


def run():
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("", PORT), ConceptMapHandler) as httpd:
        print(f"🚀 Serveur de Carte Conceptuelle démarré sur : http://localhost:{PORT}")
        print(f"🔑 Clé DeepSeek configurée par défaut")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nArrêt du serveur.")
            httpd.server_close()

if __name__ == '__main__':
    run()
