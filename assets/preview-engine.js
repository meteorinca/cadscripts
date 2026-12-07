/**
 * Parametric CAD Preview Engine for Onshape FeatureScripts
 * Renders accurate orthographic/blueprint SVGs directly from each script's math.
 */

const NS = 'http://www.w3.org/2000/svg';

function fmt(n) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function dimLine(x1, y1, x2, y2, label, offset = 0) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const ox = nx * offset;
  const oy = ny * offset;
  const ax1 = x1 + ox;
  const ay1 = y1 + oy;
  const ax2 = x2 + ox;
  const ay2 = y2 + oy;
  const mx = (ax1 + ax2) / 2;
  const my = (ay1 + ay2) / 2;
  const tick = 3;
  return `
    <g class="cad-dim">
      ${offset !== 0 ? `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${(ax1 + nx * 2).toFixed(2)}" y2="${(ay1 + ny * 2).toFixed(2)}" class="cad-dim-ext"/>
      <line x1="${x2.toFixed(2)}" y1="${y2.toFixed(2)}" x2="${(ax2 + nx * 2).toFixed(2)}" y2="${(ay2 + ny * 2).toFixed(2)}" class="cad-dim-ext"/>` : ''}
      <line x1="${ax1.toFixed(2)}" y1="${ay1.toFixed(2)}" x2="${ax2.toFixed(2)}" y2="${ay2.toFixed(2)}" class="cad-dim-line"/>
      <circle cx="${ax1.toFixed(2)}" cy="${ay1.toFixed(2)}" r="${tick * 0.55}" class="cad-dim-dot"/>
      <circle cx="${ax2.toFixed(2)}" cy="${ay2.toFixed(2)}" r="${tick * 0.55}" class="cad-dim-dot"/>
      <rect x="${(mx - label.length * 3.1 - 4).toFixed(2)}" y="${(my - 7.5).toFixed(2)}" width="${(label.length * 6.2 + 8).toFixed(2)}" height="15" rx="3" class="cad-dim-pill"/>
      <text x="${mx.toFixed(2)}" y="${(my + 3.5).toFixed(2)}" text-anchor="middle" class="cad-dim-text">${escapeXml(label)}</text>
    </g>
  `;
}

function renderBoltCircleTemplate(p, detailed) {
  const pitchRadius = p.pitchDiameter / 2;
  const holeRadius = p.hole / 2;
  const centerRadius = p.center / 2;
  const step = (2 * Math.PI) / p.count;
  const neighborDistance = 2 * pitchRadius * Math.sin(step / 2);

  let error = null;
  if (neighborDistance < p.hole + 1) {
    error = 'Leave at least 1 mm between adjacent holes.';
  } else if (pitchRadius < centerRadius + holeRadius + 1) {
    error = 'Leave at least 1 mm between the center and bolt holes.';
  }

  const outerR = pitchRadius + holeRadius + p.margin;
  const pad = detailed ? outerR * 0.34 : outerR * 0.16;
  const vb = outerR + pad;

  const holes = [];
  for (let i = 0; i < p.count; i++) {
    const a = i * step;
    const cx = pitchRadius * Math.cos(a);
    const cy = -pitchRadius * Math.sin(a);
    holes.push(`<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${holeRadius.toFixed(2)}" class="cad-cutout"/>`);
    if (detailed) {
      holes.push(`<line x1="${(cx - holeRadius - 1.5).toFixed(2)}" y1="${cy.toFixed(2)}" x2="${(cx + holeRadius + 1.5).toFixed(2)}" y2="${cy.toFixed(2)}" class="cad-centerline"/>`);
      holes.push(`<line x1="${cx.toFixed(2)}" y1="${(cy - holeRadius - 1.5).toFixed(2)}" x2="${cx.toFixed(2)}" y2="${(cy + holeRadius + 1.5).toFixed(2)}" class="cad-centerline"/>`);
    }
  }

  // Build compound path with evenodd fill so holes are transparent
  const scale = 100 / outerR;
  const sOuter = outerR * scale;
  const sPitch = pitchRadius * scale;
  const sCenter = centerRadius * scale;
  const sHole = holeRadius * scale;

  let scaledHoles = '';
  let holeCrosses = '';
  for (let i = 0; i < p.count; i++) {
    const a = i * step;
    const cx = sPitch * Math.cos(a);
    const cy = -sPitch * Math.sin(a);
    scaledHoles += `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${sHole.toFixed(2)}" class="cad-hole"/>`;
    if (detailed) {
      holeCrosses += `<line x1="${(cx - sHole - 4).toFixed(2)}" y1="${cy.toFixed(2)}" x2="${(cx + sHole + 4).toFixed(2)}" y2="${cy.toFixed(2)}" class="cad-centerline"/>`;
      holeCrosses += `<line x1="${cx.toFixed(2)}" y1="${(cy - sHole - 4).toFixed(2)}" x2="${cx.toFixed(2)}" y2="${(cy + sHole + 4).toFixed(2)}" class="cad-centerline"/>`;
    }
  }

  const dims = detailed
    ? dimLine(-sOuter, sOuter + 24, sOuter, sOuter + 24, `Ø ${fmt(outerR * 2)} mm`) +
      dimLine(-sPitch, -sOuter - 20, sPitch, -sOuter - 20, `BCD ${fmt(p.pitchDiameter)} mm`)
    : '';

  const svg = `
    <svg viewBox="${detailed ? '-145 -145 290 295' : '-118 -118 236 236'}" xmlns="${NS}" class="cad-svg">
      <line x1="-112" y1="0" x2="112" y2="0" class="cad-centerline"/>
      <line x1="0" y1="-112" x2="0" y2="112" class="cad-centerline"/>
      <circle cx="0" cy="0" r="${sOuter.toFixed(2)}" class="cad-solid"/>
      <circle cx="0" cy="0" r="${sPitch.toFixed(2)}" class="cad-construction"/>
      <circle cx="0" cy="0" r="${sCenter.toFixed(2)}" class="cad-hole"/>
      ${scaledHoles}
      ${holeCrosses}
      ${dims}
    </svg>
  `;

  return {
    svg,
    error,
    viewLabel: 'Top Plan (XY)',
    dimensions: `Ø ${fmt(outerR * 2)} × ${fmt(p.thickness)} mm`
  };
}

function renderCableComb(p, detailed) {
  const slotRadius = p.slotWidth / 2;
  let error = null;
  if (p.slotDepth < slotRadius + 1) {
    error = 'Slot depth must exceed half the slot width by at least 1 mm.';
  } else if (p.head < p.shank + 1) {
    error = 'The head clearance diameter must exceed the shank diameter by at least 1 mm.';
  } else if (p.recess > p.thickness - 1) {
    error = 'Leave at least 1 mm of thickness below the screw head recess.';
  }

  const headRadius = p.head / 2;
  const mountOffset = headRadius + 2;
  const rail = 2 * mountOffset;
  const pitch = p.slotWidth + p.divider;
  const width = (p.slots - 1) * pitch + p.slotWidth + 2 * rail;
  const height = rail + p.slotDepth;
  const slotShoulder = rail + slotRadius;

  const scale = Math.min(220 / width, 130 / height);
  const sx = (x) => (x - width / 2) * scale;
  const sy = (y) => (height / 2 - y) * scale;

  let d = `M ${sx(0).toFixed(2)} ${sy(height).toFixed(2)}`;
  for (let i = 0; i < p.slots; i++) {
    const left = rail + i * pitch;
    const right = left + p.slotWidth;
    d += ` L ${sx(left).toFixed(2)} ${sy(height).toFixed(2)}`;
    d += ` L ${sx(left).toFixed(2)} ${sy(slotShoulder).toFixed(2)}`;
    d += ` A ${(slotRadius * scale).toFixed(2)} ${(slotRadius * scale).toFixed(2)} 0 0 0 ${sx(right).toFixed(2)} ${sy(slotShoulder).toFixed(2)}`;
    d += ` L ${sx(right).toFixed(2)} ${sy(height).toFixed(2)}`;
  }
  d += ` L ${sx(width).toFixed(2)} ${sy(height).toFixed(2)}`;
  d += ` L ${sx(width).toFixed(2)} ${sy(0).toFixed(2)}`;
  d += ` L ${sx(0).toFixed(2)} ${sy(0).toFixed(2)} Z`;

  const mounts = [
    [mountOffset, mountOffset],
    [width - mountOffset, mountOffset]
  ];
  const mountSvg = mounts
    .map(([mx, my]) => `
      <circle cx="${sx(mx).toFixed(2)}" cy="${sy(my).toFixed(2)}" r="${(headRadius * scale).toFixed(2)}" class="cad-recess"/>
      <circle cx="${sx(mx).toFixed(2)}" cy="${sy(my).toFixed(2)}" r="${((p.shank / 2) * scale).toFixed(2)}" class="cad-hole"/>
    `)
    .join('');

  const dims = detailed
    ? dimLine(sx(0), sy(0) + 24, sx(width), sy(0) + 24, `${fmt(width)} mm`) +
      dimLine(sx(width) + 24, sy(0), sx(width) + 24, sy(height), `${fmt(height)} mm`)
    : '';

  const svg = `
    <svg viewBox="${detailed ? '-155 -105 320 215' : '-130 -82 260 164'}" xmlns="${NS}" class="cad-svg">
      <path d="${d}" class="cad-solid"/>
      ${mountSvg}
      ${dims}
    </svg>
  `;

  return {
    svg,
    error,
    viewLabel: 'Top Plan (XY)',
    dimensions: `${fmt(width)} × ${fmt(height)} × ${fmt(p.thickness)} mm`
  };
}

function renderCableSpool(p, detailed) {
  const flange = p.flange / 2;
  const core = p.core / 2;
  const bore = p.bore / 2;
  const thickness = p.thickness;
  const endOfCore = thickness + p.width;
  const height = endOfCore + thickness;

  let error = null;
  if (flange - core < 3) {
    error = 'Leave at least 3 mm between the core and flange radii.';
  } else if (core - bore < 2) {
    error = 'Leave at least 2 mm of material around the axle bore.';
  }

  // Render full cross-section (both halves around Z axis) like an engineering section view!
  const scale = Math.min(200 / (p.flange), 150 / height);
  const sx = (r) => r * scale;
  const sy = (z) => (height / 2 - z) * scale;

  const rightHalf = [
    [bore, 0], [flange, 0], [flange, thickness], [core, thickness],
    [core, endOfCore], [flange, endOfCore], [flange, height], [bore, height]
  ];
  const leftHalf = rightHalf.map(([r, z]) => [-r, z]);

  const toPoints = (pts) => pts.map(([x, y]) => `${sx(x).toFixed(2)},${sy(y).toFixed(2)}`).join(' ');

  const dims = detailed
    ? dimLine(sx(-flange), sy(0) + 24, sx(flange), sy(0) + 24, `Ø ${fmt(p.flange)} mm`) +
      dimLine(sx(flange) + 24, sy(0), sx(flange) + 24, sy(height), `${fmt(height)} mm`) +
      dimLine(sx(-bore), sy(height) - 20, sx(bore), sy(height) - 20, `Ø ${fmt(p.bore)}`)
    : '';

  const svg = `
    <svg viewBox="${detailed ? '-155 -125 325 250' : '-125 -96 250 192'}" xmlns="${NS}" class="cad-svg">
      <defs>
        <pattern id="spoolHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" class="cad-hatch-line"/>
        </pattern>
      </defs>
      <rect x="${sx(-bore).toFixed(2)}" y="${sy(height).toFixed(2)}" width="${(sx(bore) * 2).toFixed(2)}" height="${(height * scale).toFixed(2)}" class="cad-bore-bg"/>
      <polygon points="${toPoints(rightHalf)}" class="cad-solid"/>
      <polygon points="${toPoints(rightHalf)}" fill="url(#spoolHatch)" class="cad-hatch-overlay"/>
      <polygon points="${toPoints(leftHalf)}" class="cad-solid"/>
      <polygon points="${toPoints(leftHalf)}" fill="url(#spoolHatch)" class="cad-hatch-overlay"/>
      <line x1="0" y1="${(sy(height) - 14).toFixed(2)}" x2="0" y2="${(sy(0) + 14).toFixed(2)}" class="cad-centerline"/>
      <line x1="${sx(-core).toFixed(2)}" y1="${sy(thickness).toFixed(2)}" x2="${sx(core).toFixed(2)}" y2="${sy(thickness).toFixed(2)}" class="cad-hidden"/>
      <line x1="${sx(-core).toFixed(2)}" y1="${sy(endOfCore).toFixed(2)}" x2="${sx(core).toFixed(2)}" y2="${sy(endOfCore).toFixed(2)}" class="cad-hidden"/>
      ${dims}
    </svg>
  `;

  return {
    svg,
    error,
    viewLabel: 'Full Section (XZ)',
    dimensions: `Ø ${fmt(p.flange)} × ${fmt(height)} mm`
  };
}

function renderCuteDinosaur(p, detailed) {
  const curves = [
    [[10,78], [12,87], [28,88], [32,78]],
    [[32,78], [37,67], [28,51], [35,42]],
    [[35,42], [42,53], [54,57], [65,55]],
    [[65,55], [81,55], [89,45], [94,33]],
    [[94,33], [103,27], [113,24], [119,31]],
    [[119,31], [120,33], [121,29], [119,26]],
    [[119,26], [113,12], [97,12], [82,20]],
    [[82,20], [81,15], [81,6], [81,3]],
    [[81,3], [81,1], [79,0], [77,0]],
    [[77,0], [74,0], [71,0], [68,0]],
    [[68,0], [66,0], [65,1], [65,3]],
    [[65,3], [65,7], [65,11], [65,14]],
    [[65,14], [59,12], [52,12], [47,14]],
    [[47,14], [47,10], [47,6], [47,3]],
    [[47,3], [47,1], [46,0], [44,0]],
    [[44,0], [41,0], [38,0], [35,0]],
    [[35,0], [33,0], [32,1], [32,3]],
    [[32,3], [32,7], [32,10], [32,13]],
    [[32,13], [24,15], [19,22], [18,31]],
    [[18,31], [16,42], [20,55], [21,63]],
    [[21,63], [16,61], [10,61], [6,64]],
    [[6,64], [2,66], [0,70], [0,73]],
    [[0,73], [0,75], [7,74], [10,78]]
  ];
  const plates = [
    [40,47,5.0], [51,55,6.2], [65,58,6.8],
    [79,53,6.0], [89,44,5.1], [97,33,4.0]
  ];
  const smileCurves = [
    [[2.7,69.5], [7,66], [12,66], [16,69.7]],
    [[16,69.7], [13,64.5], [6,64.2], [2.7,69.5]]
  ];

  const tx = (x) => (x - 60) * 1.75;
  const ty = (y) => (44 - y) * 1.75;

  function buildPath(segs) {
    let d = `M ${tx(segs[0][0][0]).toFixed(2)} ${ty(segs[0][0][1]).toFixed(2)}`;
    for (const s of segs) {
      d += ` C ${tx(s[1][0]).toFixed(2)} ${ty(s[1][1]).toFixed(2)}, ${tx(s[2][0]).toFixed(2)} ${ty(s[2][1]).toFixed(2)}, ${tx(s[3][0]).toFixed(2)} ${ty(s[3][1]).toFixed(2)}`;
    }
    return d + ' Z';
  }

  const bodyPath = buildPath(curves);
  const smilePath = buildPath(smileCurves);
  const single = Boolean(p.singleSolid);

  const bodyFill = single ? '#a3d12c' : '#b3d930';
  const plateFill = single ? '#a3d12c' : '#ff6b06';
  const faceFill = single ? '#8ab521' : '#0e1606';

  const plateSvg = plates
    .map(([px, py, pr]) => `<circle cx="${tx(px).toFixed(2)}" cy="${ty(py).toFixed(2)}" r="${(pr * 1.75).toFixed(2)}" fill="${plateFill}" stroke="var(--cad-stroke)" stroke-width="1.35"/>`)
    .join('');

  const dims = detailed
    ? dimLine(tx(0), ty(0) + 22, tx(120), ty(0) + 22, `${fmt(p.length)} mm`)
    : '';

  const approxHeight = (p.length * 88) / 120;
  const svg = `
    <svg viewBox="${detailed ? '-130 -100 265 210' : '-120 -90 245 180'}" xmlns="${NS}" class="cad-svg">
      <g>
        ${plateSvg}
        <path d="${bodyPath}" fill="${bodyFill}" stroke="var(--cad-stroke)" stroke-width="1.5" stroke-linejoin="round"/>
        <circle cx="${tx(22).toFixed(2)}" cy="${ty(76).toFixed(2)}" r="${(2.0 * 1.75).toFixed(2)}" fill="${faceFill}"/>
        <path d="${smilePath}" fill="${faceFill}"/>
      </g>
      ${dims}
    </svg>
  `;

  return {
    svg,
    error: null,
    viewLabel: single ? 'Front Elevation (Single Solid)' : 'Front Elevation (4 Color Parts)',
    dimensions: `${fmt(p.length)} × ${fmt(approxHeight)} × ${fmt(p.thickness)} mm`
  };
}

function renderHoneycombTrivet(p, detailed) {
  const radius = p.diameter / 2;
  const cellRadius = p.cellWidth / Math.sqrt(3);
  const pitch = p.cellWidth + p.web;
  const innerRadius = radius - p.rim;

  let error = null;
  if (cellRadius > innerRadius) {
    error = 'Increase the diameter or reduce the opening or rim width to fit a cell.';
  }

  const scale = 100 / radius;
  const rowStep = (pitch * Math.sqrt(3)) / 2;
  const rowLimit = Math.floor(innerRadius / rowStep);
  const colLimit = Math.ceil(innerRadius / pitch);

  let hexes = '';
  let cellCount = 0;
  if (!error) {
    for (let row = -rowLimit; row <= rowLimit; row++) {
      const stagger = row !== 2 * Math.floor(row / 2) ? pitch / 2 : 0;
      for (let col = -colLimit; col <= colLimit; col++) {
        const cx = col * pitch + stagger;
        const cy = row * rowStep;
        let fits = true;
        const pts = [];
        for (let c = 0; c < 6; c++) {
          const angle = ((90 + 60 * c) * Math.PI) / 180;
          const vx = cx + cellRadius * Math.cos(angle);
          const vy = cy + cellRadius * Math.sin(angle);
          if (Math.hypot(vx, vy) > innerRadius) {
            fits = false;
            break;
          }
          pts.push(`${(vx * scale).toFixed(2)},${(-vy * scale).toFixed(2)}`);
        }
        if (fits) {
          cellCount++;
          hexes += `<polygon points="${pts.join(' ')}" class="cad-hole"/>`;
        }
      }
    }
  }

  const dims = detailed
    ? dimLine(-100, 122, 100, 122, `Ø ${fmt(p.diameter)} mm`)
    : '';

  const svg = `
    <svg viewBox="${detailed ? '-138 -125 276 270' : '-118 -118 236 236'}" xmlns="${NS}" class="cad-svg">
      <circle cx="0" cy="0" r="100" class="cad-solid"/>
      <circle cx="0" cy="0" r="${(innerRadius * scale).toFixed(2)}" class="cad-construction"/>
      ${hexes}
      ${dims}
    </svg>
  `;

  return {
    svg,
    error,
    viewLabel: `Top Plan (${cellCount} hex cells)`,
    dimensions: `Ø ${fmt(p.diameter)} × ${fmt(p.thickness)} mm`
  };
}

function renderRosetteKnob(p, detailed) {
  const tipRadius = p.diameter / 2;
  const rootRadius = tipRadius * 0.83;
  const hexRadius = p.bore / Math.sqrt(3);

  let error = null;
  if (hexRadius + 2 > rootRadius) {
    error = 'Reduce the bore or increase the knob diameter to leave a 2 mm wall.';
  }

  const scale = 100 / tipRadius;
  const pointCount = 2 * p.lobes;
  const step = (2 * Math.PI) / pointCount;
  const pts = [];
  const handles = [];

  for (let i = 0; i < pointCount; i++) {
    const a = i * step;
    const r = i % 2 === 0 ? tipRadius : rootRadius;
    pts.push([r * Math.cos(a) * scale, -r * Math.sin(a) * scale]);
    const h = ((r * Math.sin(step)) / 3) * scale;
    handles.push([-Math.sin(a) * h, -Math.cos(a) * h]);
  }

  let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < pointCount; i++) {
    const next = (i + 1) % pointCount;
    const c1x = pts[i][0] + handles[i][0];
    const c1y = pts[i][1] + handles[i][1];
    const c2x = pts[next][0] - handles[next][0];
    const c2y = pts[next][1] - handles[next][1];
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${pts[next][0].toFixed(2)} ${pts[next][1].toFixed(2)}`;
  }
  d += ' Z';

  const hexPts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    hexPts.push(`${(hexRadius * Math.cos(a) * scale).toFixed(2)},${(-hexRadius * Math.sin(a) * scale).toFixed(2)}`);
  }

  const dims = detailed
    ? dimLine(-100, 122, 100, 122, `Ø ${fmt(p.diameter)} mm`) +
      dimLine(-hexRadius * scale, -118, hexRadius * scale, -118, `HEX ${fmt(p.bore)} mm`)
    : '';

  const svg = `
    <svg viewBox="${detailed ? '-138 -140 276 285' : '-118 -118 236 236'}" xmlns="${NS}" class="cad-svg">
      <line x1="-110" y1="0" x2="110" y2="0" class="cad-centerline"/>
      <line x1="0" y1="-110" x2="0" y2="110" class="cad-centerline"/>
      <circle cx="0" cy="0" r="100" class="cad-construction"/>
      <path d="${d}" class="cad-solid"/>
      <polygon points="${hexPts.join(' ')}" class="cad-hole"/>
      ${dims}
    </svg>
  `;

  return {
    svg,
    error,
    viewLabel: `Top Plan (${p.lobes} lobes)`,
    dimensions: `Ø ${fmt(p.diameter)} × ${fmt(p.thickness)} mm`
  };
}

function renderSortingTray(p, detailed) {
  const pitch = p.diameter + p.wall;
  const width = p.columns * pitch + p.wall;
  const length = p.rows * pitch + p.wall;
  const height = p.depth + p.floor;

  const scale = Math.min(210 / width, 155 / length);
  const w = width * scale;
  const l = length * scale;
  const r = (p.diameter / 2) * scale;

  let pockets = '';
  for (let row = 0; row < p.rows; row++) {
    for (let col = 0; col < p.columns; col++) {
      const cx = (col - (p.columns - 1) / 2) * pitch * scale;
      const cy = -(row - (p.rows - 1) / 2) * pitch * scale;
      pockets += `
        <circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${r.toFixed(2)}" class="cad-recess"/>
        <circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(r * 0.86).toFixed(2)}" class="cad-pocket-inner"/>
      `;
    }
  }

  const dims = detailed
    ? dimLine(-w / 2, l / 2 + 22, w / 2, l / 2 + 22, `${fmt(width)} mm`) +
      dimLine(w / 2 + 22, -l / 2, w / 2 + 22, l / 2, `${fmt(length)} mm`)
    : '';

  const svg = `
    <svg viewBox="${detailed ? '-150 -115 315 235' : '-125 -95 250 190'}" xmlns="${NS}" class="cad-svg">
      <rect x="${(-w / 2).toFixed(2)}" y="${(-l / 2).toFixed(2)}" width="${w.toFixed(2)}" height="${l.toFixed(2)}" rx="3" class="cad-solid"/>
      ${pockets}
      ${dims}
    </svg>
  `;

  return {
    svg,
    error: null,
    viewLabel: `Top Plan (${p.rows * p.columns} pockets)`,
    dimensions: `${fmt(width)} × ${fmt(length)} × ${fmt(height)} mm`
  };
}

function renderSweepingNameplate(p, detailed) {
  const line1 = (p.text || '').trim();
  const line2 = (p.text2 || '').trim();
  let error = null;
  if (!line1 && !line2) {
    error = 'Enter text containing visible letters or numbers.';
  }

  // Simulate the swept curved nameplate in a stylized 3/4 isometric-perspective projection
  const rad = (p.angle * Math.PI) / 180;
  const sweepFactor = Math.sin(rad); // vertical rise
  const depthFactor = Math.cos(rad); // horizontal depth
  const maxChars = Math.max(line1.length, line2.length, 3);
  const estWidth = Math.max(40, maxChars * p.height * 0.68 + 6);
  const estDepth = Math.max(18, (p.height * 2.2 + 5) * Math.max(0.4, depthFactor) + 6);
  const estHeight = 3 + (p.height * 2.2 + 5) * sweepFactor;

  const baseW = 200;
  const baseH = 22 + depthFactor * 26;
  const skewX = -16 - (90 - p.angle) * 0.15;
  const scaleY = 0.55 + sweepFactor * 0.5;
  const fontSize = Math.min(34, Math.max(16, 150 / Math.max(maxChars, 4.5)));

  const dims = detailed
    ? dimLine(-102, 72, 102, 72, `≈ ${fmt(estWidth)} mm`) +
      dimLine(116, 52, 116, -42, `${fmt(p.angle)}° sweep`)
    : '';

  // Draw side arc indicator showing the sweep angle
  const arcR = 26;
  const arcX = -112;
  const arcY = 48;
  const endX = arcX + arcR * Math.cos(rad);
  const endY = arcY - arcR * Math.sin(rad);

  const svg = `
    <svg viewBox="${detailed ? '-150 -95 315 195' : '-130 -82 260 164'}" xmlns="${NS}" class="cad-svg">
      <!-- Swept base plate (isometric style) -->
      <polygon points="-104,50 104,50 116,${(50 - baseH).toFixed(1)} -92,${(50 - baseH).toFixed(1)}" class="cad-solid"/>
      <polygon points="-104,50 104,50 104,59 -104,59" class="cad-base-front"/>
      <polygon points="104,50 116,${(50 - baseH).toFixed(1)} 116,${(59 - baseH).toFixed(1)} 104,59" class="cad-base-side"/>

      <!-- Curved lettering extrusion shadow -->
      <g transform="translate(3, ${(-4 - sweepFactor * 14).toFixed(1)}) skewX(${skewX.toFixed(1)}) scale(1, ${scaleY.toFixed(2)})" opacity="0.32">
        <text x="0" y="${(-fontSize * 0.25).toFixed(1)}" text-anchor="middle" font-size="${fontSize.toFixed(1)}" class="cad-nameplate-extrude">${escapeXml(line1 || ' ')}</text>
        <text x="0" y="${(fontSize * 0.85).toFixed(1)}" text-anchor="middle" font-size="${fontSize.toFixed(1)}" class="cad-nameplate-extrude">${escapeXml(line2 || ' ')}</text>
      </g>

      <!-- Curved lettering front face -->
      <g transform="translate(0, ${(-8 - sweepFactor * 16).toFixed(1)}) skewX(${skewX.toFixed(1)}) scale(1, ${scaleY.toFixed(2)})">
        <text x="0" y="${(-fontSize * 0.25).toFixed(1)}" text-anchor="middle" font-size="${fontSize.toFixed(1)}" class="cad-nameplate-text">${escapeXml(line1 || ' ')}</text>
        <text x="0" y="${(fontSize * 0.85).toFixed(1)}" text-anchor="middle" font-size="${fontSize.toFixed(1)}" class="cad-nameplate-text">${escapeXml(line2 || ' ')}</text>
      </g>

      ${detailed ? `
        <g class="cad-sweep-arc">
          <line x1="${arcX}" y1="${arcY}" x2="${arcX + arcR + 4}" y2="${arcY}" class="cad-construction"/>
          <line x1="${arcX}" y1="${arcY}" x2="${endX.toFixed(1)}" y2="${endY.toFixed(1)}" class="cad-accent-line"/>
          <path d="M ${(arcX + arcR).toFixed(1)} ${arcY} A ${arcR} ${arcR} 0 0 0 ${endX.toFixed(1)} ${endY.toFixed(1)}" fill="none" class="cad-accent-line"/>
        </g>
      ` : ''}
      ${dims}
    </svg>
  `;

  return {
    svg,
    error,
    viewLabel: `3/4 Swept Preview (${p.angle}°)`,
    dimensions: `≈ ${fmt(estWidth)} × ${fmt(estDepth)} × ${fmt(estHeight)} mm`
  };
}

export function renderPreview(scriptId, params, detailed = false) {
  switch (scriptId) {
    case 'BoltCircleTemplate':
      return renderBoltCircleTemplate(params, detailed);
    case 'CableComb':
      return renderCableComb(params, detailed);
    case 'CableSpool':
      return renderCableSpool(params, detailed);
    case 'dino':
      return renderCuteDinosaur(params, detailed);
    case 'HoneycombTrivet':
      return renderHoneycombTrivet(params, detailed);
    case 'RosetteKnob':
      return renderRosetteKnob(params, detailed);
    case 'SortingTray':
      return renderSortingTray(params, detailed);
    case 'Sweepingnmplate':
      return renderSweepingNameplate(params, detailed);
    default:
      return {
        svg: `<svg viewBox="-100 -100 200 200" xmlns="${NS}" class="cad-svg"><circle cx="0" cy="0" r="60" class="cad-solid"/></svg>`,
        error: null,
        viewLabel: 'Preview',
        dimensions: 'Parametric'
      };
  }
}
