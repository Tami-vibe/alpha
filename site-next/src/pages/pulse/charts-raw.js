
Chart.defaults.color = '#9aa4b5';
Chart.defaults.font.family = "-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui";
Chart.defaults.borderColor = '#232936';
Chart.defaults.plugins.legend.labels.boxWidth = 12;
Chart.defaults.plugins.legend.labels.font = { size: 11 };

const palette = {
  blue: '#6ea8ff',
  purple: '#a78bfa',
  green: '#4ade80',
  yellow: '#fbbf24',
  red: '#f87171',
  teal: '#5eead4',
  pink: '#f472b6',
};

// ===== AUTO US SAAR =====
new Chart(document.getElementById('autoUS'), {
  type: 'line',
  data: {
    labels: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct'],
    datasets: [{
      label: 'US SAAR (millions)',
      data: [14.9, 15.6, 16.1, 16.1, 16.1, 16.5, 16.3, 16.8, 16.3, 15.5],
      borderColor: palette.blue,
      backgroundColor: 'rgba(110,168,255,0.15)',
      fill: true, tension: 0.3, pointRadius: 4
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, scales:{ y:{ min:14, max:17.5, grid:{color:'#232936'} }, x:{grid:{color:'#232936'}} } }
});

// ===== EU BEV share =====
new Chart(document.getElementById('autoEU'), {
  type: 'line',
  data: {
    labels: ['Jan','Q1','H1','YTD Aug'],
    datasets: [{
      label: 'BEV market share (%)',
      data: [19.3, 19.4, 20.7, 21.7],
      borderColor: palette.green,
      backgroundColor: 'rgba(74,222,128,0.15)',
      fill: true, tension: 0.2, pointRadius: 5
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, scales:{ y:{min:18, max:23, grid:{color:'#232936'}}, x:{grid:{color:'#232936'}}}}
});

// EU growth bar
new Chart(document.getElementById('autoEUgrowth'), {
  type: 'bar',
  data: {
    labels: ['Jan','Jan–Feb','Q1','Jan–Apr','Jan–May','H1','YTD Aug'],
    datasets: [{
      label: 'YoY growth (%)',
      data: [-3.9, -1.2, 4.0, 4.2, 4.0, 5.7, 5.3],
      backgroundColor: ctx => ctx.raw >= 0 ? palette.green : palette.red
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{grid:{color:'#232936'}}, x:{grid:{color:'#232936'}}}}
});

// ===== HOTEL RevPAR =====
new Chart(document.getElementById('hotelRevPAR'), {
  type: 'line',
  data: {
    labels: ['Jan','Mar','Apr','May','Jun','Jul','Aug'],
    datasets: [{
      label: 'RevPAR (USD)',
      data: [79.69, 108.99, 107.73, 110.76, 120.97, 119.77, 107.43],
      borderColor: palette.purple,
      backgroundColor: 'rgba(167,139,250,0.15)',
      fill: true, tension: 0.3, pointRadius:5
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, scales:{y:{grid:{color:'#232936'}}, x:{grid:{color:'#232936'}}}}
});

// ===== HOTEL Occ & ADR =====
new Chart(document.getElementById('hotelOccADR'), {
  type: 'bar',
  data: {
    labels: ['Jan','Mar','Apr','May','Jun','Jul','Aug'],
    datasets: [
      { label: 'Occupancy (%)', data: [52.4, 64.9, 64.9, 65.7, 69.6, 69.7, 66.4], backgroundColor: palette.blue, yAxisID:'y' },
      { label: 'ADR (USD)', data: [152.09, 168.06, 165.90, 168.51, 173.76, 171.74, 161.78], backgroundColor: palette.yellow, yAxisID:'y1', type:'line', borderColor: palette.yellow, tension: 0.3 }
    ]
  },
  options: { responsive:true, maintainAspectRatio:false,
    scales: {
      y: { position:'left', grid:{color:'#232936'}, title:{display:true, text:'Occupancy %'} },
      y1:{ position:'right', grid:{display:false}, title:{display:true, text:'ADR USD'} },
      x: { grid:{color:'#232936'}}
    } }
});

// ===== TRAVEL forecast revisions =====
new Chart(document.getElementById('travelUS'), {
  type: 'bar',
  data: {
    labels: ['Spring 2026 Forecast', 'Fall 2026 (Nov) Forecast'],
    datasets: [{
      label: 'US Travel Spending ($T, real)',
      data: [1.37, 1.35],
      backgroundColor: [palette.green, palette.red]
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{min:1.3, max:1.4, grid:{color:'#232936'}}, x:{grid:{display:false}}}}
});

// ===== TRAVEL segments =====
new Chart(document.getElementById('travelSegments'), {
  type: 'doughnut',
  data: {
    labels: ['Domestic leisure ($902B)', 'Other domestic (~$285B)', 'International inbound ($163B)'],
    datasets: [{
      data: [902, 285, 163],
      backgroundColor: [palette.blue, palette.teal, palette.pink],
      borderColor: '#141821',
      borderWidth: 2
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{position:'bottom'}}}
});

// Gen Z travel growth
new Chart(document.getElementById('travelGenZ'), {
  type: 'bar',
  data: {
    labels: ['Gen Z', 'Overall population'],
    datasets: [{
      label: 'Travel spend YoY growth (%)',
      data: [8.5, 3.0],
      backgroundColor: [palette.blue, palette.yellow]
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{grid:{color:'#232936'}}, x:{grid:{display:false}}}}
});

// ===== RESTAURANT =====
new Chart(document.getElementById('restaurantOverview'), {
  type: 'bar',
  data: {
    labels: ['Industry Sales ($T)', 'Workforce (M)', 'Nominal Growth %', 'Real Growth %'],
    datasets: [{
      label: '2026',
      data: [1.55, 15.8, 4.8, 1.3],
      backgroundColor: [palette.green, palette.blue, palette.yellow, palette.purple]
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{grid:{color:'#232936'}, type:'logarithmic'}, x:{grid:{display:false}}}}
});

// ===== APPAREL US monthly =====
new Chart(document.getElementById('apparelUS'), {
  type: 'line',
  data: {
    labels: ['Jan','Feb','Mar','Apr','May','Jun','Jul'],
    datasets: [{
      label: 'Clothing store sales ($B, seasonally adjusted)',
      data: [27.002, 27.797, 27.854, 27.706, 27.986, 27.786, 28.313],
      borderColor: palette.pink,
      backgroundColor: 'rgba(244,114,182,0.15)',
      fill: true, tension: 0.3, pointRadius:4
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, scales:{y:{min:26, max:29, grid:{color:'#232936'}}, x:{grid:{color:'#232936'}}}}
});

// Global growth by region
new Chart(document.getElementById('apparelGlobal'), {
  type: 'bar',
  data: {
    labels: ['Europe', 'US (fashion)', 'China (fashion)', 'Global apparel'],
    datasets: [{
      label: '2026 forecast growth (%)',
      data: [1.5, 2.0, 2.0, 2.7],
      backgroundColor: [palette.blue, palette.purple, palette.red, palette.green]
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{grid:{color:'#232936'}}, x:{grid:{display:false}}}}
});

// Wardrobe by generation
new Chart(document.getElementById('apparelGen'), {
  type: 'bar',
  data: {
    labels: ['Millennials','Gen X','Gen Z','Boomers'],
    datasets: [{
      label: 'Annual wardrobe spend ($)',
      data: [2120, 1890, 1340, 1150],
      backgroundColor: [palette.blue, palette.purple, palette.pink, palette.yellow]
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{grid:{color:'#232936'}}, x:{grid:{display:false}}}}
});

// ===== LUXURY market =====
new Chart(document.getElementById('luxuryMarket'), {
  type: 'bar',
  data: {
    labels: ['2024','2025','2026 (low)','2026 (high)'],
    datasets: [{
      label: 'Personal luxury goods (€B)',
      data: [364, 358, 365, 373],
      backgroundColor: [palette.teal, palette.red, palette.yellow, palette.green]
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{min:340, max:380, grid:{color:'#232936'}}, x:{grid:{display:false}}}}
});

// Chinese share
new Chart(document.getElementById('luxuryChina'), {
  type: 'bar',
  data: {
    labels: ['2019 (peak)','2024','Early 2026 (Bain)','Mid 2026 (BofA)'],
    datasets: [{
      label: 'Chinese consumer % of global luxury',
      data: [40, 25, 22, 29],
      backgroundColor: palette.red
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{min:0, max:45, grid:{color:'#232936'}}, x:{grid:{display:false}}}}
});

// Wealth concentration
new Chart(document.getElementById('luxuryWealth'), {
  type: 'doughnut',
  data: {
    labels: ['Wealthy buyers (46–47%)', 'All other buyers (53–54%)'],
    datasets: [{
      data: [46.5, 53.5],
      backgroundColor: [palette.green, palette.blue],
      borderColor: '#141821',
      borderWidth: 2
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{position:'bottom'}}}
});

// ===== GEN SPENDING =====
new Chart(document.getElementById('genSpend'), {
  type: 'bar',
  data: {
    labels: ['Boomers','Millennials','Gen Z'],
    datasets: [{
      label: '2026 global spend ($T)',
      data: [8.3, 8.0, 5.4],
      backgroundColor: palette.blue
    }, {
      label: '2036 projected ($T)',
      data: [9.7, 15.6, 12.4],
      backgroundColor: palette.purple
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, scales:{y:{grid:{color:'#232936'}}, x:{grid:{display:false}}}}
});

// Luxury Gen Z vs Boomers
new Chart(document.getElementById('genLuxury'), {
  type: 'bar',
  data: {
    labels: ['Gen Z', 'Gen X', 'Boomers'],
    datasets: [{
      label: 'Jewelry/gems spend H1 2026 ($)',
      data: [151310, 29500, 0],
      backgroundColor: palette.pink
    }, {
      label: 'Luxury handbags H1 2026 ($)',
      data: [66030, 0, 23120],
      backgroundColor: palette.yellow
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, scales:{y:{grid:{color:'#232936'}, type:'logarithmic'}, x:{grid:{display:false}}}}
});

// Gen Z share
new Chart(document.getElementById('genZShare'), {
  type: 'line',
  data: {
    labels: ['2000','2026','2036','2050'],
    datasets: [{
      label: 'Gen Z % of world spending',
      data: [4.1, 18.2, 20.1, 21.2],
      borderColor: palette.pink,
      backgroundColor: 'rgba(244,114,182,0.15)',
      fill: true, tension: 0.3, pointRadius: 5
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, scales:{y:{min:0, max:25, grid:{color:'#232936'}}, x:{grid:{color:'#232936'}}}}
});

// PCE Sep 2026
new Chart(document.getElementById('pceServicesGoods'), {
  type: 'bar',
  data: {
    labels: ['Services', 'Goods'],
    datasets: [{
      label: 'Sep 2026 monthly increase ($B)',
      data: [78.1, 35.1],
      backgroundColor: [palette.purple, palette.blue]
    }]
  },
  options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{grid:{color:'#232936'}}, x:{grid:{display:false}}}}
});

