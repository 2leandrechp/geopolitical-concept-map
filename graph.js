/**
 * Module Moteur de Graphe (Vis-Network) pour Cartes Conceptuelles Fermées
 * Conforme aux règles méthodologiques de Joseph Novak
 * 
 * Évite rigoureusement :
 * 1. L'entrechevauchement des flèches et propositions (séparation géométrique des arêtes multiples, parallèles et réciproques)
 * 2. Le chevauchement des flèches sur les blocs concepts (contournement intelligent par physique des forces et optimisation Bézier)
 */

class ConceptMapGraph {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.network = null;
    this.nodesDataSet = null;
    this.edgesDataSet = null;
    this.rawData = null;
    this.physicsEnabled = true;
    this.highlightLoopsActive = false;
    this._isOptimizing = false;
    this._optTimeout = null;

    // Palette sémantique par catégorie (Joseph Novak)
    this.categoryStyles = {
      'Acteur': {
        color: { background: '#091e3a', border: '#38bdf8', highlight: { background: '#0c2d57', border: '#7dd3fc' } },
        font: { color: '#f8fafc' },
        badgeColor: '#38bdf8'
      },
      'Espace': {
        color: { background: '#06281e', border: '#34d399', highlight: { background: '#0a4232', border: '#6ee7b7' } },
        font: { color: '#f8fafc' },
        badgeColor: '#34d399'
      },
      'Ressource': {
        color: { background: '#2d1e05', border: '#fbbf24', highlight: { background: '#452f08', border: '#fde68a' } },
        font: { color: '#f8fafc' },
        badgeColor: '#fbbf24'
      },
      'Tension': {
        color: { background: '#320e10', border: '#f87171', highlight: { background: '#4c1518', border: '#fca5a5' } },
        font: { color: '#f8fafc' },
        badgeColor: '#f87171'
      },
      'Institution': {
        color: { background: '#260e3b', border: '#c084fc', highlight: { background: '#3b175c', border: '#e9d5ff' } },
        font: { color: '#f8fafc' },
        badgeColor: '#c084fc'
      },
      'Enjeu': {
        color: { background: '#06262d', border: '#22d3ee', highlight: { background: '#0a3d48', border: '#67e8f9' } },
        font: { color: '#f8fafc' },
        badgeColor: '#22d3ee'
      }
    };

    this.defaultStyle = {
      color: { background: '#1e293b', border: '#94a3b8', highlight: { background: '#334155', border: '#cbd5e1' } },
      font: { color: '#f8fafc' },
      badgeColor: '#94a3b8'
    };
  }

  /**
   * Calcule les coordonnées du point de contrôle de Bézier (via) pour une arête
   */
  getCurveControlPoint(from, to, roundness, curveType) {
    const dx = to.x - from.x;
    const dy = from.y - to.y; // Système d'axes de Vis-Network
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-4) return { x: from.x, y: from.y };

    const pi = Math.PI;
    let angle;
    if (curveType === 'curvedCW') {
      angle = (Math.atan2(dy, dx) + (0.5 * roundness + 0.5) * pi) % (2 * pi);
    } else if (curveType === 'curvedCCW') {
      angle = (Math.atan2(dy, dx) + (0.5 * -roundness + 0.5) * pi) % (2 * pi);
    } else {
      return { x: 0.5 * (from.x + to.x), y: 0.5 * (from.y + to.y) };
    }

    const factor = (0.5 * roundness + 0.5) * len;
    return {
      x: from.x + factor * Math.sin(angle),
      y: from.y + factor * Math.cos(angle)
    };
  }

  /**
   * Calcule un point intermédiaire sur une courbe Bézier quadratique à t (0 <= t <= 1)
   */
  getBezierPoint(p0, via, p2, t) {
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;
    const a = 2 * mt * t;
    return {
      x: mt2 * p0.x + a * via.x + t2 * p2.x,
      y: mt2 * p0.y + a * via.y + t2 * p2.y
    };
  }

  /**
   * Teste si un point 2D intersecte un rectangle englobant (avec marge de sécurité)
   */
  isPointInBox(pt, box, padding = 18) {
    return (
      pt.x >= box.left - padding &&
      pt.x <= box.right + padding &&
      pt.y >= box.top - padding &&
      pt.y <= box.bottom + padding
    );
  }

  /**
   * Initialise ou met à jour le graphe avec les données reçues
   */
  setData(graphData) {
    this.rawData = graphData;
    const topic = (graphData.topic || '').trim();
    const rawNodes = [...(graphData.nodes || [])];
    const rawEdges = [...(graphData.edges || [])];

    // Trouver ou créer le Nœud Cœur du sujet au centre exact de l'image (0, 0)
    let centralNodeId = null;
    if (topic) {
      const match = rawNodes.find(n => n.label && n.label.toLowerCase() === topic.toLowerCase());
      if (match) {
        centralNodeId = match.id;
        match.isCentralTopic = true;
      } else {
        centralNodeId = 'central_topic_node';
        rawNodes.unshift({
          id: centralNodeId,
          label: topic,
          category: 'Enjeu',
          description: `Sujet et cœur systémique de la carte conceptuelle : "${topic}".`,
          isCentralTopic: true
        });

        // Relier le sujet central aux 5 concepts clés les plus connectés
        const degreeMap = {};
        rawEdges.forEach(e => {
          degreeMap[e.source] = (degreeMap[e.source] || 0) + 1;
          degreeMap[e.target] = (degreeMap[e.target] || 0) + 1;
        });

        const topHubs = Object.keys(degreeMap)
          .filter(id => id !== centralNodeId)
          .sort((a, b) => degreeMap[b] - degreeMap[a])
          .slice(0, 5);

        const hubVerbs = ['structure', 'articulé autour de', 'englobe', 'se manifeste par', 'conditionne'];
        topHubs.forEach((hubId, idx) => {
          rawEdges.push({
            source: centralNodeId,
            target: hubId,
            label: hubVerbs[idx % hubVerbs.length],
            type: 'controle'
          });
        });
      }
    }

    // 1. Préparation des Nœuds concepts au format Novak
    const formattedNodes = rawNodes.map(n => {
      const isCentral = (n.id === centralNodeId || n.isCentralTopic);
      if (isCentral) {
        return {
          id: n.id,
          label: n.label,
          title: `<b>⭐ Sujet Central : ${n.label}</b><br/>${n.description || ''}`,
          shape: 'box',
          shapeProperties: {
            borderRadius: 10
          },
          x: 0,
          y: 0,
          mass: 5, // Masse supérieure pour maintenir fermement le titre au centre du système
          margin: { top: 12, bottom: 12, left: 22, right: 22 },
          borderWidth: 3,
          borderWidthSelected: 4,
          color: {
            background: '#0a2342',
            border: '#38bdf8',
            highlight: { background: '#0c2d57', border: '#7dd3fc' }
          },
          font: {
            color: '#ffffff',
            size: 15,
            face: 'Outfit, Inter, sans-serif',
            weight: '700'
          },
          shadow: {
            enabled: true,
            color: 'rgba(56, 189, 248, 0.45)',
            size: 18,
            x: 0,
            y: 0
          },
          rawCategory: 'Sujet Central',
          rawDescription: n.description,
          isCentral: true
        };
      }

      const style = this.categoryStyles[n.category] || this.defaultStyle;
      return {
        id: n.id,
        label: n.label,
        title: `<b>${n.label}</b> [${n.category}]<br/>${n.description || ''}`,
        shape: 'box',
        shapeProperties: {
          borderRadius: 8
        },
        margin: { top: 9, bottom: 9, left: 14, right: 14 },
        borderWidth: 2,
        borderWidthSelected: 3,
        color: style.color,
        font: {
          color: style.font.color,
          size: 13,
          face: 'Inter, sans-serif',
          weight: '600'
        },
        shadow: {
          enabled: true,
          color: 'rgba(0,0,0,0.5)',
          size: 8,
          x: 2,
          y: 4
        },
        rawCategory: n.category,
        rawDescription: n.description
      };
    });

    // 2. Traitement géométrique préventif : regrouper les arêtes par paire de nœuds (indépendamment du sens)
    const pairGroups = new Map();
    rawEdges.forEach((e, index) => {
      const pairKey = [e.source, e.target].sort().join('___');
      if (!pairGroups.has(pairKey)) {
        pairGroups.set(pairKey, []);
      }
      pairGroups.get(pairKey).push({ edge: e, index });
    });

    const formattedEdges = [];
    pairGroups.forEach((group) => {
      const count = group.length;
      group.forEach((item, i) => {
        const e = item.edge;
        const index = item.index;

        let curveType = 'curvedCW';
        let roundness = 0.22;

        if (count === 2) {
          const first = group[0].edge;
          const second = group[1].edge;
          const isReciprocal = (first.source === second.target && first.target === second.source);

          if (isReciprocal) {
            // Réciproque (A->B et B->A) : courbures symétriques avec grand écart pour éviter le chevauchement des verbes
            curveType = 'curvedCW';
            roundness = 0.32;
          } else {
            // Parallèle (même direction A->B) : une arête à gauche (CW) et l'autre à droite (CCW)
            curveType = i === 0 ? 'curvedCW' : 'curvedCCW';
            roundness = 0.28;
          }
        } else if (count > 2) {
          // Plus de 2 arêtes entre les deux mêmes concepts : couches étagées CW / CCW
          const side = i % 2 === 0 ? 'curvedCW' : 'curvedCCW';
          const layer = Math.floor(i / 2);
          curveType = side;
          roundness = 0.24 + layer * 0.18;
        }

        formattedEdges.push({
          id: `e_${index}`,
          from: e.source,
          to: e.target,
          label: e.label,
          arrows: {
            to: {
              enabled: true,
              scaleFactor: 0.85,
              type: 'arrow'
            }
          },
          arrowStrikethrough: false, // Empêche strictement la pointe de transpercer la boîte conceptuelle
          font: {
            size: 11,
            face: 'JetBrains Mono, monospace',
            color: '#cbd5e1',
            background: 'rgba(15, 23, 42, 0.92)',
            strokeWidth: 0,
            align: 'horizontal'
          },
          color: {
            color: '#475569',
            highlight: '#38bdf8',
            hover: '#94a3b8'
          },
          smooth: {
            enabled: true,
            type: curveType,
            roundness: roundness
          },
          width: 1.5,
          selectionWidth: 3,
          hoverWidth: 2,
          rawType: e.type,
          rawLabel: e.label,
          pairKey: [e.source, e.target].sort().join('___')
        });
      });
    });

    this.nodesDataSet = new vis.DataSet(formattedNodes);
    this.edgesDataSet = new vis.DataSet(formattedEdges);

    const data = {
      nodes: this.nodesDataSet,
      edges: this.edgesDataSet
    };

    // 3. Physique anti-chevauchement : répulsion 100%, grands ressorts et couloirs aérés
    const options = {
      nodes: {
        scaling: { min: 14, max: 28 },
        borderWidth: 2
      },
      edges: {
        arrowStrikethrough: false,
        font: { strokeWidth: 0 }
      },
      physics: {
        enabled: this.physicsEnabled,
        solver: 'forceAtlas2Based',
        forceAtlas2Based: {
          gravitationalConstant: -160, // Répulsion forte pour dégager des couloirs de passage entre concepts
          centralGravity: 0.008,        // Gravité douce pour éviter tout agglomérat central
          springLength: 260,            // Longueur de ressort généreuse garantissant l'espace entre concepts
          springConstant: 0.04,         // Souplesse d'ajustement
          damping: 0.65,
          avoidOverlap: 1.0             // 100% d'évitement d'intersection de boîtes de nœuds
        },
        stabilization: {
          iterations: 200,
          updateInterval: 25
        }
      },
      interaction: {
        hover: true,
        tooltipDelay: 150,
        multiselect: false,
        navigationButtons: false,
        zoomView: true,
        dragView: true
      }
    };

    // Nettoyer l'ancien graphe si existant
    if (this.network) {
      this.network.destroy();
    }

    this.network = new vis.Network(this.container, data, options);

    // Une fois stabilisé, lancer le contournement géométrique des obstacles
    this.network.once('stabilizationIterationsDone', () => {
      this.scheduleTrajectoryOptimization(50);
    });

    // Lors d'une stabilisation progressive
    this.network.on('stabilized', () => {
      this.scheduleTrajectoryOptimization(100);
    });

    // Ré-optimiser après déplacement manuel de nœuds
    this.network.on('dragEnd', () => {
      this.scheduleTrajectoryOptimization(80);
    });

    this.bindEvents();
  }

  /**
   * Planifie l'optimisation des trajectoires avec anti-rebond (debounce)
   */
  scheduleTrajectoryOptimization(delay = 80) {
    if (this._optTimeout) {
      clearTimeout(this._optTimeout);
    }
    this._optTimeout = setTimeout(() => {
      this.optimizeEdgeTrajectories();
    }, delay);
  }

  /**
   * Moteur d'Évitement d'Obstacles et d'Anti-Entrechevauchement :
   * Détecte si la trajectoire d'une flèche intersecte un bloc conceptuel intermédiaire
   * ou si deux étiquettes de propositions se superposent, et ajuste automatiquement
   * leur courbure (type CW/CCW et roundness) pour les dégager.
   */
  optimizeEdgeTrajectories() {
    if (!this.network || !this.edgesDataSet || !this.nodesDataSet || this._isOptimizing) return;
    this._isOptimizing = true;

    try {
      const positions = this.network.getPositions();
      const nodeIds = this.nodesDataSet.getIds();
      
      const nodeBoxes = {};
      nodeIds.forEach(id => {
        try {
          const box = this.network.getBoundingBox(id);
          if (box) {
            nodeBoxes[id] = box;
          }
        } catch (e) {
          // BoundingBox indisponible temporairement
        }
      });

      const allEdges = this.edgesDataSet.get();
      const edgeUpdates = [];
      const edgeMidpoints = [];

      // Profils de trajectoires candidates
      const candidateConfigs = [
        { type: 'curvedCW', roundness: 0.22 },
        { type: 'curvedCCW', roundness: 0.22 },
        { type: 'curvedCW', roundness: 0.38 },
        { type: 'curvedCCW', roundness: 0.38 },
        { type: 'curvedCW', roundness: 0.55 },
        { type: 'curvedCCW', roundness: 0.55 },
        { type: 'curvedCW', roundness: 0.72 },
        { type: 'curvedCCW', roundness: 0.72 }
      ];

      allEdges.forEach(edge => {
        const fromPos = positions[edge.from];
        const toPos = positions[edge.to];
        if (!fromPos || !toPos) return;

        const currentSmooth = edge.smooth || { type: 'curvedCW', roundness: 0.25 };
        const obstacles = nodeIds.filter(id => id !== edge.from && id !== edge.to && nodeBoxes[id]);

        const testConfig = (cfg) => {
          const via = this.getCurveControlPoint(fromPos, toPos, cfg.roundness, cfg.type);
          let collisions = 0;
          let minDistanceToObstacle = 99999;
          const samples = 15;

          for (let s = 1; s < samples; s++) {
            const t = s / samples;
            const pt = this.getBezierPoint(fromPos, via, toPos, t);

            for (let o = 0; o < obstacles.length; o++) {
              const box = nodeBoxes[obstacles[o]];
              if (this.isPointInBox(pt, box, 18)) {
                collisions++;
              }
              const cx = (box.left + box.right) / 2;
              const cy = (box.top + box.bottom) / 2;
              const dist = Math.hypot(pt.x - cx, pt.y - cy);
              if (dist < minDistanceToObstacle) {
                minDistanceToObstacle = dist;
              }
            }
          }
          return { collisions, minDistanceToObstacle, via };
        };

        const currentResult = testConfig(currentSmooth);

        let bestConfig = currentSmooth;
        let chosenVia = currentResult.via;

        // Si la trajectoire de l'arête coupe un bloc concept intermédiaire, on dévie l'arête
        if (currentResult.collisions > 0) {
          let bestScore = -Infinity;

          candidateConfigs.forEach(cand => {
            const res = testConfig(cand);
            // Score : privilégie 0 collision, puis la distance d'éloignement aux blocs, tout en modérant l'amplitude
            const score = - (res.collisions * 25000) + Math.min(res.minDistanceToObstacle, 200) - (cand.roundness * 35);
            if (score > bestScore) {
              bestScore = score;
              bestConfig = cand;
              chosenVia = res.via;
            }
          });

          edgeUpdates.push({
            id: edge.id,
            smooth: {
              enabled: true,
              type: bestConfig.type,
              roundness: bestConfig.roundness
            }
          });
        }

        // Enregistrer le milieu de la flèche (emplacement du texte / verbe)
        const midPt = this.getBezierPoint(fromPos, chosenVia, toPos, 0.5);
        edgeMidpoints.push({ edgeId: edge.id, point: midPt, edge, currentSmooth: bestConfig });
      });

      // 4. Détecter et résoudre les collisions entre étiquettes de flèches (textes superposés)
      for (let i = 0; i < edgeMidpoints.length; i++) {
        for (let j = i + 1; j < edgeMidpoints.length; j++) {
          const em1 = edgeMidpoints[i];
          const em2 = edgeMidpoints[j];
          if (em1.edge.pairKey === em2.edge.pairKey) continue;

          const dist = Math.hypot(em1.point.x - em2.point.x, em1.point.y - em2.point.y);
          if (dist < 48) {
            // Deux étiquettes se chevauchent : inverser et amplifier la courbure de la deuxième
            const newRoundness = Math.min(0.8, (em2.currentSmooth.roundness || 0.25) + 0.22);
            const newType = em2.currentSmooth.type === 'curvedCW' ? 'curvedCCW' : 'curvedCW';
            edgeUpdates.push({
              id: em2.edgeId,
              smooth: {
                enabled: true,
                type: newType,
                roundness: newRoundness
              }
            });
          }
        }
      }

      // Appliquer les mises à jour optimisées dans le DataSet
      if (edgeUpdates.length > 0) {
        this.edgesDataSet.update(edgeUpdates);
      }
    } finally {
      this._isOptimizing = false;
    }
  }

  /**
   * Associe les écouteurs d'événements du canvas
   */
  bindEvents() {
    // Clic sur un nœud
    this.network.on('click', (params) => {
      if (params.nodes.length > 0) {
        const nodeId = params.nodes[0];
        this.selectNodeAndHighlight(nodeId);
      } else {
        this.resetHighlights();
        if (window.onNodeDeselected) {
          window.onNodeDeselected();
        }
      }
    });

    // Double clic : recentrer sur le nœud
    this.network.on('doubleClick', (params) => {
      if (params.nodes.length > 0) {
        this.focusNode(params.nodes[0]);
      }
    });
  }

  /**
   * Sélectionne un nœud et met en surbrillance ses voisins et propositions
   */
  selectNodeAndHighlight(nodeId) {
    const connectedNodes = this.network.getConnectedNodes(nodeId);
    const connectedEdges = this.network.getConnectedEdges(nodeId);

    const allNodes = this.nodesDataSet.get();
    const allEdges = this.edgesDataSet.get();

    // Mettre à jour l'opacité pour focaliser l'attention
    const nodeUpdates = allNodes.map(n => {
      if (n.id === nodeId || connectedNodes.includes(n.id)) {
        return { id: n.id, opacity: 1.0 };
      }
      return { id: n.id, opacity: 0.2 };
    });

    const edgeUpdates = allEdges.map(e => {
      if (connectedEdges.includes(e.id)) {
        return { id: e.id, color: { color: '#38bdf8' }, width: 2.5 };
      }
      return { id: e.id, color: { color: 'rgba(71, 85, 105, 0.15)' }, width: 1 };
    });

    this.nodesDataSet.update(nodeUpdates);
    this.edgesDataSet.update(edgeUpdates);

    // Notifier l'application pour ouvrir l'inspecteur
    if (window.onNodeSelected) {
      const nodeData = this.nodesDataSet.get(nodeId);
      const incomingEdges = allEdges.filter(e => e.to === nodeId).map(e => ({
        source: this.nodesDataSet.get(e.from)?.label || e.from,
        sourceId: e.from,
        label: e.label,
        type: e.rawType
      }));
      const outgoingEdges = allEdges.filter(e => e.from === nodeId).map(e => ({
        target: this.nodesDataSet.get(e.to)?.label || e.to,
        targetId: e.to,
        label: e.label,
        type: e.rawType
      }));

      window.onNodeSelected(nodeData, incomingEdges, outgoingEdges);
    }
  }

  /**
   * Réinitialise les surbrillances
   */
  resetHighlights() {
    if (!this.nodesDataSet) return;

    const allNodes = this.nodesDataSet.get().map(n => ({ id: n.id, opacity: 1.0 }));
    const allEdges = this.edgesDataSet.get().map(e => ({
      id: e.id,
      color: { color: '#475569', highlight: '#38bdf8' },
      width: 1.5
    }));

    this.nodesDataSet.update(allNodes);
    this.edgesDataSet.update(allEdges);
  }

  /**
   * Focalise la caméra sur un nœud particulier avec animation
   */
  focusNode(nodeId) {
    if (!this.network) return;
    this.network.focus(nodeId, {
      scale: 1.15,
      animation: {
        duration: 700,
        easingFunction: 'easeInOutQuad'
      }
    });
    this.network.selectNodes([nodeId]);
    this.selectNodeAndHighlight(nodeId);
  }

  /**
   * Centrer la vue sur l'ensemble du système (Zoom to fit)
   */
  fitAll() {
    if (!this.network) return;
    this.network.fit({
      offset: { x: 0, y: 20 },
      animation: {
        duration: 600,
        easingFunction: 'easeInOutQuad'
      }
    });
  }

  /**
   * Active ou fige la simulation physique des forces
   */
  togglePhysics() {
    this.physicsEnabled = !this.physicsEnabled;
    if (this.network) {
      this.network.setOptions({ physics: { enabled: this.physicsEnabled } });
      if (!this.physicsEnabled) {
        // En figeant, garantir que les arêtes restent optimisées
        this.scheduleTrajectoryOptimization(50);
      }
    }
    return this.physicsEnabled;
  }

  /**
   * Détecte et met en surbrillance les boucles de rétroaction (cycles fermés)
   */
  highlightClosedLoops() {
    if (!this.edgesDataSet || !this.nodesDataSet) return false;

    this.highlightLoopsActive = !this.highlightLoopsActive;

    if (!this.highlightLoopsActive) {
      this.resetHighlights();
      return false;
    }

    const allEdges = this.edgesDataSet.get();
    const adj = {};
    allEdges.forEach(e => {
      if (!adj[e.from]) adj[e.from] = [];
      adj[e.from].push({ to: e.to, edgeId: e.id });
    });

    const loopEdgeIds = new Set();
    const loopNodeIds = new Set();

    // 1. Détection des cycles 2-nodes : A -> B et B -> A
    allEdges.forEach(e1 => {
      const reverse = allEdges.find(e2 => e2.from === e1.to && e2.to === e1.from);
      if (reverse) {
        loopEdgeIds.add(e1.id);
        loopEdgeIds.add(reverse.id);
        loopNodeIds.add(e1.from);
        loopNodeIds.add(e1.to);
      }
    });

    // 2. Détection des cycles 3-nodes : A -> B -> C -> A
    Object.keys(adj).forEach(a => {
      adj[a].forEach(edgeAB => {
        const b = edgeAB.to;
        if (adj[b]) {
          adj[b].forEach(edgeBC => {
            const c = edgeBC.to;
            if (adj[c]) {
              const edgeCA = adj[c].find(e => e.to === a);
              if (edgeCA) {
                loopEdgeIds.add(edgeAB.edgeId);
                loopEdgeIds.add(edgeBC.edgeId);
                loopEdgeIds.add(edgeCA.edgeId);
                loopNodeIds.add(a);
                loopNodeIds.add(b);
                loopNodeIds.add(c);
              }
            }
          });
        }
      });
    });

    // Appliquer la surbrillance néon pour les boucles
    const edgeUpdates = allEdges.map(e => {
      if (loopEdgeIds.has(e.id)) {
        return {
          id: e.id,
          color: { color: '#fbbf24', highlight: '#fef08a' },
          width: 3.5
        };
      }
      return {
        id: e.id,
        color: { color: 'rgba(71, 85, 105, 0.15)' },
        width: 1
      };
    });

    const allNodes = this.nodesDataSet.get();
    const nodeUpdates = allNodes.map(n => {
      if (loopNodeIds.has(n.id)) {
        return { id: n.id, opacity: 1.0, borderWidth: 3 };
      }
      return { id: n.id, opacity: 0.25 };
    });

    this.edgesDataSet.update(edgeUpdates);
    this.nodesDataSet.update(nodeUpdates);

    return true;
  }
}

window.ConceptMapGraph = ConceptMapGraph;
