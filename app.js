/**
 * Contrôleur Principal de l'Application de Cartes Conceptuelles
 * Orchestration : Formulaires, API DeepSeek, Graphe, Inspecteur et Historique
 */

document.addEventListener('DOMContentLoaded', () => {
  // Instances & État
  const graph = new ConceptMapGraph('network-container');
  let currentGraphData = null;
  let loadingInterval = null;

  // Éléments du DOM
  const formGenerate = document.getElementById('form-generate');
  const inputTopic = document.getElementById('input-topic');
  const btnSubmit = document.getElementById('btn-submit');
  const btnSpinner = btnSubmit.querySelector('.btn-spinner');
  const btnText = btnSubmit.querySelector('.btn-text');

  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingStatus = document.getElementById('loading-status');
  const emptyState = document.getElementById('empty-state');

  // Métriques
  const valNodes = document.getElementById('val-nodes');
  const valEdges = document.getElementById('val-edges');
  const valLoops = document.getElementById('val-loops');
  const valDensity = document.getElementById('val-density');
  const badgeNodes = document.getElementById('badge-nodes');
  const summaryCard = document.getElementById('summary-card');
  const summaryText = document.getElementById('summary-text');

  // Toolbar & Contrôles
  const btnTogglePhysics = document.getElementById('btn-toggle-physics');
  const btnHighlightLoops = document.getElementById('btn-highlight-loops');
  const btnResetZoom = document.getElementById('btn-reset-zoom');
  const inputSearchNode = document.getElementById('input-search-node');
  const btnClearSearch = document.getElementById('btn-clear-search');

  // Menus & Modales
  const btnExportMenu = document.getElementById('btn-export-menu');
  const exportMenu = document.getElementById('export-menu');
  const btnToggleSettings = document.getElementById('btn-toggle-settings');
  const modalSettings = document.getElementById('modal-settings');
  const btnToggleHistory = document.getElementById('btn-toggle-history');
  const modalHistory = document.getElementById('modal-history');
  const historyList = document.getElementById('history-list');
  const btnClearHistory = document.getElementById('btn-clear-history');

  // Paramètres
  const settingModel = document.getElementById('setting-model');
  const settingMinNodes = document.getElementById('setting-min-nodes');
  const settingApiKey = document.getElementById('setting-api-key');

  // Inspecteur latéral
  const inspectorDrawer = document.getElementById('inspector-drawer');
  const inspectorTitle = document.getElementById('inspector-title');
  const inspectorCat = document.getElementById('inspector-cat');
  const inspectorDesc = document.getElementById('inspector-desc');
  const listOutgoing = document.getElementById('list-outgoing');
  const listIncoming = document.getElementById('list-incoming');
  const countOutgoing = document.getElementById('count-outgoing');
  const countIncoming = document.getElementById('count-incoming');
  const btnCloseInspector = document.getElementById('btn-close-inspector');

  // Charger les paramètres depuis le LocalStorage si disponibles
  const savedModel = localStorage.getItem('concept_map_model');
  if (savedModel) settingModel.value = savedModel;
  const savedApiKey = localStorage.getItem('concept_map_api_key');
  if (savedApiKey) settingApiKey.value = savedApiKey;
  const savedMinNodes = localStorage.getItem('concept_map_min_nodes');
  if (savedMinNodes) settingMinNodes.value = savedMinNodes;

  // Masquer l'inspecteur par défaut
  inspectorDrawer.classList.add('collapsed');

  // ==========================================
  // Gestion de la Génération
  // ==========================================

  formGenerate.addEventListener('submit', async (e) => {
    e.preventDefault();
    const topic = inputTopic.value.trim();
    if (!topic) return;

    await generateConceptMap(topic);
  });

  // Clic sur un sujet suggéré (Presets)
  document.querySelectorAll('.preset-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      const topic = pill.getAttribute('data-topic');
      inputTopic.value = topic;
      generateConceptMap(topic);
    });
  });

  // Paramètre d'URL direct pour chargement immédiat (ex: ?topic=Détroit d'Ormuz)
  const urlParams = new URLSearchParams(window.location.search);
  const initialTopic = urlParams.get('topic');
  if (initialTopic) {
    inputTopic.value = initialTopic;
    generateConceptMap(initialTopic);
  }

  async function generateConceptMap(topic) {
    // État de chargement
    setLoading(true, topic);

    const model = settingModel.value || 'deepseek-v4-flash';
    const apiKey = settingApiKey.value.trim();
    const minNodes = parseInt(settingMinNodes.value) || 30;

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic,
          model: model,
          apiKey: apiKey,
          minNodes: minNodes
        })
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || `Erreur serveur (${response.status})`);
      }

      currentGraphData = result.data;
      displayConceptMap(currentGraphData);
      saveToHistory(currentGraphData);

    } catch (err) {
      console.error('Erreur de génération :', err);
      alert(`⚠️ Impossible de générer la carte conceptuelle :\n${err.message}\n\nVérifiez votre connexion ou que le serveur local server.py est bien lancé.`);
    } finally {
      setLoading(false);
    }
  }

  function displayConceptMap(data) {
    if (!data || !data.nodes || data.nodes.length === 0) return;

    // Masquer le placeholder initial
    emptyState.style.display = 'none';

    // Rendu du graphe Vis-Network
    graph.setData(data);

    // Mise à jour des métriques
    const totalNodes = data.nodes.length;
    const totalEdges = data.edges.length;
    valNodes.textContent = totalNodes;
    valEdges.textContent = totalEdges;
    valLoops.textContent = data.metrics?.feedbackLoops || 0;
    valDensity.textContent = data.metrics?.density || '0.00';

    // Validation du seuil des 30 éléments
    if (totalNodes >= 30) {
      badgeNodes.textContent = `✓ ${totalNodes} concepts (Objectif atteint)`;
      badgeNodes.className = 'metric-badge success';
    } else {
      badgeNodes.textContent = `${totalNodes} / 30 concepts`;
      badgeNodes.className = 'metric-badge';
    }

    // Affichage de la synthèse systémique
    if (data.summary) {
      summaryCard.style.display = 'flex';
      summaryText.textContent = data.summary;
      summaryText.title = data.summary;
    } else {
      summaryCard.style.display = 'none';
    }

    // Affichage du titre du sujet centré sur la carte
    const canvasTopicHeader = document.getElementById('canvas-topic-header');
    const canvasTopicTitle = document.getElementById('canvas-topic-title');
    if (canvasTopicHeader && canvasTopicTitle) {
      if (data.topic) {
        canvasTopicTitle.textContent = data.topic;
        canvasTopicHeader.style.display = 'flex';
      } else {
        canvasTopicHeader.style.display = 'none';
      }
    }

    // Réinitialiser la recherche
    inputSearchNode.value = '';
  }

  function setLoading(isLoading, topic = '') {
    if (isLoading) {
      btnSubmit.disabled = true;
      btnSpinner.style.display = 'inline-block';
      btnText.textContent = 'Modélisation...';
      loadingOverlay.style.display = 'flex';
      loadingStatus.textContent = `Analyse des interdépendances systémiques pour "${topic}" via DeepSeek...`;

      // Animation séquentielle des étapes de modélisation
      let currentStep = 1;
      const steps = [
        document.getElementById('step-1'),
        document.getElementById('step-2'),
        document.getElementById('step-3'),
        document.getElementById('step-4')
      ];

      steps.forEach((s, idx) => {
        s.className = idx === 0 ? 'step-item active' : 'step-item';
      });

      clearInterval(loadingInterval);
      loadingInterval = setInterval(() => {
        currentStep = (currentStep % 4) + 1;
        steps.forEach((s, idx) => {
          s.className = (idx + 1) === currentStep ? 'step-item active' : 'step-item';
        });
      }, 3500);

    } else {
      btnSubmit.disabled = false;
      btnSpinner.style.display = 'none';
      btnText.textContent = 'Générer la carte conceptuelle';
      loadingOverlay.style.display = 'none';
      clearInterval(loadingInterval);
    }
  }

  // ==========================================
  // Inspecteur de Propositions & Événements Nœud
  // ==========================================

  window.onNodeSelected = (nodeData, incomingEdges, outgoingEdges) => {
    if (!nodeData) return;

    inspectorDrawer.classList.remove('collapsed');
    inspectorTitle.textContent = nodeData.label;
    inspectorCat.textContent = nodeData.rawCategory || 'Concept';
    inspectorCat.className = `inspector-badge cat-${(nodeData.rawCategory || 'enjeu').toLowerCase()}`;
    inspectorDesc.textContent = nodeData.rawDescription || 'Aucune définition fournie pour ce concept.';

    // Propositions sortantes : [Concept] --verbe--> [Cible]
    countOutgoing.textContent = outgoingEdges.length;
    listOutgoing.innerHTML = '';
    if (outgoingEdges.length === 0) {
      listOutgoing.innerHTML = '<p class="text-dim" style="font-size:0.75rem;">Aucune proposition sortante</p>';
    } else {
      outgoingEdges.forEach(prop => {
        const card = document.createElement('div');
        card.className = 'prop-card';
        card.innerHTML = `
          <span class="prop-relation">── ${escapeHtml(prop.label)} ──►</span>
          <span class="prop-target">${escapeHtml(prop.target)}</span>
        `;
        card.addEventListener('click', () => {
          graph.focusNode(prop.targetId);
        });
        listOutgoing.appendChild(card);
      });
    }

    // Propositions entrantes : [Source] --verbe--> [Concept]
    countIncoming.textContent = incomingEdges.length;
    listIncoming.innerHTML = '';
    if (incomingEdges.length === 0) {
      listIncoming.innerHTML = '<p class="text-dim" style="font-size:0.75rem;">Aucune proposition entrante</p>';
    } else {
      incomingEdges.forEach(prop => {
        const card = document.createElement('div');
        card.className = 'prop-card';
        card.innerHTML = `
          <span class="prop-target">${escapeHtml(prop.source)}</span>
          <span class="prop-relation">── ${escapeHtml(prop.label)} ──►</span>
        `;
        card.addEventListener('click', () => {
          graph.focusNode(prop.sourceId);
        });
        listIncoming.appendChild(card);
      });
    }
  };

  window.onNodeDeselected = () => {
    inspectorDrawer.classList.add('collapsed');
  };

  btnCloseInspector.addEventListener('click', () => {
    inspectorDrawer.classList.add('collapsed');
    graph.resetHighlights();
  });

  // ==========================================
  // Outils du Canvas (Toolbar)
  // ==========================================

  // Physique On / Off
  btnTogglePhysics.addEventListener('click', () => {
    const isEnabled = graph.togglePhysics();
    if (isEnabled) {
      btnTogglePhysics.classList.remove('active');
      btnTogglePhysics.querySelector('span').textContent = 'Physique';
    } else {
      btnTogglePhysics.classList.add('active');
      btnTogglePhysics.querySelector('span').textContent = 'Figer (Arrêt)';
    }
  });

  // Surbrillance des boucles fermées
  btnHighlightLoops.addEventListener('click', () => {
    const active = graph.highlightClosedLoops();
    if (active) {
      btnHighlightLoops.classList.add('active');
    } else {
      btnHighlightLoops.classList.remove('active');
    }
  });

  // Centrer / Recadrer la vue
  btnResetZoom.addEventListener('click', () => {
    graph.fitAll();
    graph.resetHighlights();
  });

  // Recherche d'un concept
  inputSearchNode.addEventListener('input', () => {
    const query = inputSearchNode.value.trim().toLowerCase();
    if (!query || !currentGraphData) {
      graph.resetHighlights();
      return;
    }

    const matchedNode = currentGraphData.nodes.find(n => n.label.toLowerCase().includes(query));
    if (matchedNode) {
      graph.focusNode(matchedNode.id);
    }
  });

  btnClearSearch.addEventListener('click', () => {
    inputSearchNode.value = '';
    graph.resetHighlights();
  });

  // ==========================================
  // Exports (CSV Connexions, CSV Concepts, JSON, PNG, Mermaid)
  // ==========================================

  btnExportMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    exportMenu.style.display = exportMenu.style.display === 'none' ? 'flex' : 'none';
  });

  document.addEventListener('click', () => {
    exportMenu.style.display = 'none';
  });

  document.getElementById('export-csv-propositions').addEventListener('click', () => {
    if (!currentGraphData) return alert('Veuillez d’abord générer une carte conceptuelle.');
    ConceptMapExporter.exportPropositionsCSV(currentGraphData);
  });

  document.getElementById('export-csv-concepts').addEventListener('click', () => {
    if (!currentGraphData) return alert('Veuillez d’abord générer une carte conceptuelle.');
    ConceptMapExporter.exportConceptsCSV(currentGraphData);
  });

  document.getElementById('export-json').addEventListener('click', () => {
    if (!currentGraphData) return alert('Veuillez d’abord générer une carte conceptuelle.');
    ConceptMapExporter.exportJSON(currentGraphData);
  });

  document.getElementById('export-mermaid').addEventListener('click', () => {
    if (!currentGraphData) return alert('Veuillez d’abord générer une carte conceptuelle.');
    ConceptMapExporter.exportMermaid(currentGraphData);
  });

  document.getElementById('export-png').addEventListener('click', () => {
    if (!currentGraphData || !graph.network) return alert('Veuillez d’abord générer une carte conceptuelle.');
    ConceptMapExporter.exportPNG(graph.network, currentGraphData.topic);
  });

  // ==========================================
  // Gestion des Modales (Paramètres & Historique)
  // ==========================================

  btnToggleSettings.addEventListener('click', () => {
    modalSettings.style.display = 'flex';
  });

  document.getElementById('btn-save-settings').addEventListener('click', () => {
    localStorage.setItem('concept_map_model', settingModel.value);
    localStorage.setItem('concept_map_api_key', settingApiKey.value.trim());
    localStorage.setItem('concept_map_min_nodes', settingMinNodes.value);
    modalSettings.style.display = 'none';
  });

  btnToggleHistory.addEventListener('click', () => {
    renderHistory();
    modalHistory.style.display = 'flex';
  });

  btnClearHistory.addEventListener('click', () => {
    if (confirm('Voulez-vous vraiment effacer l’historique des cartes ?')) {
      localStorage.removeItem('concept_maps_history');
      renderHistory();
    }
  });

  document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', () => {
      modalSettings.style.display = 'none';
      modalHistory.style.display = 'none';
    });
  });

  window.addEventListener('click', (e) => {
    if (e.target === modalSettings) modalSettings.style.display = 'none';
    if (e.target === modalHistory) modalHistory.style.display = 'none';
  });

  // Sauvegarde dans l'Historique local
  function saveToHistory(graphData) {
    let history = JSON.parse(localStorage.getItem('concept_maps_history') || '[]');
    const existingIndex = history.findIndex(h => h.topic.toLowerCase() === graphData.topic.toLowerCase());

    const record = {
      topic: graphData.topic,
      date: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
      nodesCount: graphData.nodes.length,
      edgesCount: graphData.edges.length,
      data: graphData
    };

    if (existingIndex >= 0) {
      history[existingIndex] = record;
    } else {
      history.unshift(record);
      if (history.length > 20) history.pop();
    }

    localStorage.setItem('concept_maps_history', JSON.stringify(history));
  }

  function renderHistory() {
    const history = JSON.parse(localStorage.getItem('concept_maps_history') || '[]');
    historyList.innerHTML = '';

    if (history.length === 0) {
      historyList.innerHTML = '<p class="empty-history">Aucune carte conceptuelle enregistrée.</p>';
      return;
    }

    history.forEach(item => {
      const card = document.createElement('div');
      card.className = 'history-item';
      card.innerHTML = `
        <div>
          <div class="history-topic">${escapeHtml(item.topic)}</div>
          <div class="history-meta">${item.nodesCount} concepts • ${item.edgesCount} propositions • ${item.date}</div>
        </div>
        <button class="btn-primary" style="padding: 4px 12px; font-size: 0.75rem;">Charger</button>
      `;

      card.querySelector('button').addEventListener('click', (e) => {
        e.stopPropagation();
        currentGraphData = item.data;
        inputTopic.value = item.topic;
        displayConceptMap(currentGraphData);
        modalHistory.style.display = 'none';
      });

      historyList.appendChild(card);
    });
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
});
