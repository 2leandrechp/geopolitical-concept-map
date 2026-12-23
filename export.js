/**
 * Module d'Exportation Multi-Formats pour Cartes Conceptuelles
 * - CSV des Connexions (Propositions sémantiques Novak) avec BOM UTF-8 pour Excel
 * - CSV des Concepts (Nœuds & Métadonnées)
 * - JSON Complet
 * - Image Haute Définition PNG
 * - Diagramme Mermaid / Markdown
 */

class ConceptMapExporter {
  /**
   * Télécharge un fichier texte/blob dans le navigateur
   */
  static downloadFile(content, fileName, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  /**
   * Export CSV des Connexions (Propositions complètes : Sujet -> Verbe -> Objet)
   */
  static exportPropositionsCSV(data) {
    if (!data || !data.edges) return;

    // Index des nœuds pour enrichir les lignes CSV
    const nodeMap = {};
    (data.nodes || []).forEach(n => {
      nodeMap[n.id] = n;
    });

    const headers = [
      'Source (Concept)',
      'Verbe de Liaison (Prédicat)',
      'Cible (Concept)',
      'Type de Relation',
      'Catégorie Source',
      'Catégorie Cible',
      'Rôle Systémique Source'
    ];

    const rows = [headers.join(';')];

    data.edges.forEach(e => {
      const srcNode = nodeMap[e.source] || {};
      const tgtNode = nodeMap[e.target] || {};

      const clean = (val) => {
        if (!val) return '""';
        return `"${String(val).replace(/"/g, '""')}"`;
      };

      const row = [
        clean(srcNode.label || e.source),
        clean(e.label || 'relié à'),
        clean(tgtNode.label || e.target),
        clean(e.type || 'flux'),
        clean(srcNode.category || 'Non spécifié'),
        clean(tgtNode.category || 'Non spécifié'),
        clean(srcNode.description || '')
      ];

      rows.push(row.join(';'));
    });

    // BOM UTF-8 (\uFEFF) pour garantir l'affichage des accents dans Microsoft Excel
    const csvContent = '\uFEFF' + rows.join('\r\n');
    const slug = (data.topic || 'carte_conceptuelle').toLowerCase().replace(/[^a-z0-9]/g, '_');
    this.downloadFile(csvContent, `propositions_${slug}.csv`, 'text/csv;charset=utf-8;');
  }

  /**
   * Export CSV de la liste des concepts / nœuds
   */
  static exportConceptsCSV(data) {
    if (!data || !data.nodes) return;

    // Calcul du degré pour chaque nœud
    const inDegree = {};
    const outDegree = {};
    (data.edges || []).forEach(e => {
      outDegree[e.source] = (outDegree[e.source] || 0) + 1;
      inDegree[e.target] = (inDegree[e.target] || 0) + 1;
    });

    const headers = [
      'ID',
      'Nom du Concept',
      'Catégorie',
      'Description / Rôle Systémique',
      'Propositions Sortantes',
      'Propositions Entrantes',
      'Degré Total'
    ];

    const rows = [headers.join(';')];

    data.nodes.forEach(n => {
      const clean = (val) => {
        if (!val) return '""';
        return `"${String(val).replace(/"/g, '""')}"`;
      };

      const outDeg = outDegree[n.id] || 0;
      const inDeg = inDegree[n.id] || 0;

      const row = [
        clean(n.id),
        clean(n.label),
        clean(n.category),
        clean(n.description),
        outDeg,
        inDeg,
        outDeg + inDeg
      ];

      rows.push(row.join(';'));
    });

    const csvContent = '\uFEFF' + rows.join('\r\n');
    const slug = (data.topic || 'carte_conceptuelle').toLowerCase().replace(/[^a-z0-9]/g, '_');
    this.downloadFile(csvContent, `concepts_${slug}.csv`, 'text/csv;charset=utf-8;');
  }

  /**
   * Export du JSON brut complet
   */
  static exportJSON(data) {
    if (!data) return;
    const jsonStr = JSON.stringify(data, null, 2);
    const slug = (data.topic || 'carte_conceptuelle').toLowerCase().replace(/[^a-z0-9]/g, '_');
    this.downloadFile(jsonStr, `carte_conceptuelle_${slug}.json`, 'application/json;charset=utf-8;');
  }

  /**
   * Export du graphe en format diagramme Mermaid (Markdown)
   */
  static exportMermaid(data) {
    if (!data || !data.nodes || !data.edges) return;

    const nodeMap = {};
    data.nodes.forEach(n => {
      nodeMap[n.id] = n;
    });

    const lines = [
      '```mermaid',
      'graph TD',
      '    %% Style des catégories',
      '    classDef acteur fill:#091e3a,stroke:#38bdf8,stroke-width:2px,color:#f8fafc;',
      '    classDef espace fill:#06281e,stroke:#34d399,stroke-width:2px,color:#f8fafc;',
      '    classDef ressource fill:#2d1e05,stroke:#fbbf24,stroke-width:2px,color:#f8fafc;',
      '    classDef tension fill:#320e10,stroke:#f87171,stroke-width:2px,color:#f8fafc;',
      '    classDef institution fill:#260e3b,stroke:#c084fc,stroke-width:2px,color:#f8fafc;',
      '    classDef enjeu fill:#06262d,stroke:#22d3ee,stroke-width:2px,color:#f8fafc;',
      ''
    ];

    // Définition des nœuds
    data.nodes.forEach(n => {
      const safeLabel = (n.label || n.id).replace(/"/g, "'");
      lines.push(`    ${n.id}["${safeLabel}"]:::${(n.category || 'enjeu').toLowerCase()}`);
    });

    lines.push('');

    // Définition des arêtes avec étiquettes de propositions
    data.edges.forEach(e => {
      const safeLabel = (e.label || 'lié à').replace(/"/g, "'");
      lines.push(`    ${e.source} -->|"${safeLabel}"| ${e.target}`);
    });

    lines.push('```');

    const content = lines.join('\n');
    const slug = (data.topic || 'carte_conceptuelle').toLowerCase().replace(/[^a-z0-9]/g, '_');
    this.downloadFile(content, `diagramme_${slug}.md`, 'text/markdown;charset=utf-8;');
  }

  /**
   * Export Image PNG haute résolution depuis le Canvas
   */
  static exportPNG(networkInstance, topic) {
    if (!networkInstance) return;

    try {
      // Trouver le canvas vis-network
      const canvas = networkInstance.canvas.frame.canvas;
      const imageURL = canvas.toDataURL('image/png');
      const slug = (topic || 'carte_conceptuelle').toLowerCase().replace(/[^a-z0-9]/g, '_');
      
      const a = document.createElement('a');
      a.href = imageURL;
      a.download = `carte_conceptuelle_${slug}.png`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => document.body.removeChild(a), 100);
    } catch (err) {
      console.error('Erreur export PNG :', err);
      alert('Impossible d’exporter en PNG : ' + err.message);
    }
  }
}

window.ConceptMapExporter = ConceptMapExporter;
