# 🕸️ Générateur de Carte Conceptuelle Géopolitique (Système Fermé)

Application web interactive de modélisation systémique permettant de générer en un seul mot une véritable **carte conceptuelle fermée** (selon la méthodologie scientifique de Joseph Novak) propulsée par l'API **DeepSeek** (modèle `deepseek-v4-flash` / `deepseek-chat`).

---

## 📌 Pourquoi une Carte Conceptuelle n'est PAS une Carte Mentale (*Mind Map*)

Dans le modèle conceptuel de Joseph Novak :
1. **Système Fermé vs Arbre Ouvert** : Une carte mentale classique (*mind map*) est un arbre radiant ou hiérarchique avec un centre et des branches qui divergent à l'infini sans jamais se reconnecter. Une **carte conceptuelle** est un **graphe interconnecté et fermé** : les concepts de différentes branches se croisent (*crosslinks*) et forment des **boucles de rétroaction** (*feedback loops*).
2. **Propositions Sémantiques Formelles** : Chaque flèche est obligatoirement qualifiée par une expression verbale active (ex: `[Iran] --menace de fermer--> [Détroit d'Ormuz]`). L'ensemble `[Concept A] + [Verbe] + [Concept B]` forme une **proposition propositionnelle** complète.
3. **Exigence Quantitaire** : L'outil génère au moins **30 concepts structurés** et plus de **45 relations étiquetées**, garantissant une densité systémique réaliste pour l'analyse géopolitique et stratégique.

---

## 🚀 Démarrage Rapide

### Option 1 : En une seule ligne (recommandé)
Double-cliquez sur `start.sh` ou exécutez dans votre terminal :
```bash
./start.sh
```
Le script démarre le serveur local et ouvre automatiquement votre navigateur sur **`http://localhost:8080`**.

### Option 2 : Via Python
```bash
python3 server.py
```
Ouvrez ensuite [http://localhost:8080](http://localhost:8080).

---

## 🌟 Fonctionnalités Clés

- **Génération en un seul mot / sujet** :
  - Tapez n'importe quel mot ou concept géopolitique (ex: *Détroit d'Ormuz, Taïwan, Canal de Suez, Guerre de l'eau, Terres rares, BRICS*).
  - DeepSeek génère instantanément **au moins 30 nœuds** et tisse toutes les liaisons verbales.
- **Visualisation Dynamique (Vis-Network)** :
  - Nœuds rectangulaires Novak avec bordures colorées par catégorie (`Acteur`, `Espace`, `Ressource`, `Tension`, `Institution`, `Enjeu`).
  - Flèches orientées avec **étiquettes de verbes lisibles et contrastées**.
  - Moteur de simulation physique (ForceAtlas2) pour un agencement harmonieux et aéré.
  - Possibilité de **figer la physique** pour réorganiser les nœuds manuellement.
- **Détecteur de Boucles de Rétroaction** :
  - Bouton dédié pour mettre en surbrillance dorée les cycles fermés ($A \to B \to A$ ou $A \to B \to C \to A$) prouvant la fermeture du système.
- **Inspecteur de Propositions** :
  - Cliquez sur n'importe quel concept pour ouvrir le tiroir latéral affichant :
    - Sa définition / rôle systémique.
    - Toutes ses **propositions sortantes** (`Concept -> verbe -> Cible`).
    - Toutes ses **propositions entrantes** (`Source -> verbe -> Concept`).
    - Clic sur une proposition pour voler directement vers le concept connecté !
- **Exports Multi-Formats Riches** :
  - **CSV des Connexions (Propositions)** : `Source;Verbe;Cible;Type;Catégorie_Source;Catégorie_Cible` (avec BOM UTF-8 pour Excel).
  - **CSV des Concepts (Nœuds)** : `ID;Libellé;Catégorie;Description;Degré`.
  - **JSON Brut** : Structure complète réutilisable.
  - **Image PNG Haute Résolution** : Téléchargement instantané pour rapports de synthèse.
  - **Diagramme Mermaid / Markdown** : Pour intégration directe dans Notion, Obsidian ou fiches de révision.
- **Historique Local (LocalStorage)** : Vos cartes générées sont mémorisées sans avoir besoin de relancer un appel API.

---

## 🔑 Configuration de l'API DeepSeek

La clé API est déjà pré-configurée dans `server.py`. Vous pouvez également la modifier à la volée depuis la fenêtre **Paramètres** de l'interface graphique.
- Modèle par défaut : `deepseek-v4-flash` (avec repli automatique vers `deepseek-chat`).
- Endpoint : `https://api.deepseek.com/chat/completions`.
