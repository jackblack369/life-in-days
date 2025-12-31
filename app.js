/**
 * Your Life in Days - Interactive visualization with SQLite storage
 */
(function() {
  // API Base URL
  const API_BASE = '';  // Same origin
  
  // DOM Elements
  const dobForm = document.getElementById('dobForm');
  const birthdateInput = document.getElementById('birthdate');
  const lifeExpectancyInput = document.getElementById('lifeExpectancy');
  const chartContainer = document.getElementById('chartContainer');
  const chart = document.getElementById('chart');
  const yAxisLabels = document.getElementById('yAxisLabels');
  const stats = document.getElementById('stats');
  const controls = document.getElementById('controls');
  const modal = document.getElementById('modal');
  const modalClose = document.getElementById('modalClose');
  const modalTitle = document.getElementById('modalTitle');
  const modalDate = document.getElementById('modalDate');
  const dayNoteInput = document.getElementById('dayNote');
  const saveNoteBtn = document.getElementById('saveNote');
  const deleteNoteBtn = document.getElementById('deleteNote');
  const tooltip = document.getElementById('tooltip');
  const colorBtns = document.querySelectorAll('.color-btn');
  
  // Zoom & Navigation Elements
  const zoomSlider = document.getElementById('zoomSlider');
  const zoomInBtn = document.getElementById('zoomIn');
  const zoomOutBtn = document.getElementById('zoomOut');
  const zoomLevelEl = document.getElementById('zoomLevel');
  const gotoDateInput = document.getElementById('gotoDate');
  const gotoBtn = document.getElementById('gotoBtn');
  const gotoTodayBtn = document.getElementById('gotoToday');
  const gotoAgeInput = document.getElementById('gotoAge');
  const gotoAgeBtn = document.getElementById('gotoAgeBtn');
  
  // Database Elements
  const exportBtn = document.getElementById('exportBtn');
  const importBtn = document.getElementById('importBtn');
  const importFile = document.getElementById('importFile');
  const dbStatus = document.getElementById('dbStatus');

  // State
  let birthDate = null;
  let lifeExpectancy = 90;
  let markedDays = {};
  let currentDayIndex = null;
  let selectedColor = '#ff6b6b';
  let currentZoom = 3;

  // Initialize
  async function init() {
    showDbStatus('Loading data from server...', 'info');
    await loadFromServer();
    setupEventListeners();
    
    if (birthDate) {
      birthdateInput.value = formatDateForInput(birthDate);
      lifeExpectancyInput.value = lifeExpectancy;
      generateChart();
    }
    showDbStatus('Connected to life_in_days.sqlite ✓', 'success');
    setTimeout(() => showDbStatus(''), 2000);
  }

  // Load data from server (SQLite file)
  async function loadFromServer() {
    try {
      // Load settings
      const settingsRes = await fetch(`${API_BASE}/api/settings`);
      if (settingsRes.ok) {
        const settings = await settingsRes.json();
        if (settings.birthDate) {
          birthDate = new Date(settings.birthDate);
        }
        if (settings.lifeExpectancy) {
          lifeExpectancy = parseInt(settings.lifeExpectancy);
        }
        if (settings.zoom) {
          currentZoom = parseInt(settings.zoom);
          zoomSlider.value = currentZoom;
        }
      }
      
      // Load marked days
      const markedRes = await fetch(`${API_BASE}/api/marked-days`);
      if (markedRes.ok) {
        markedDays = await markedRes.json();
      }
    } catch (error) {
      console.error('Failed to load from server:', error);
      showDbStatus('Failed to connect to server', 'error');
    }
  }

  // Save settings to server (SQLite file)
  async function saveSettingsToServer() {
    try {
      const response = await fetch(`${API_BASE}/api/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birthDate: birthDate ? birthDate.toISOString() : null,
          lifeExpectancy: lifeExpectancy.toString(),
          zoom: currentZoom.toString()
        })
      });
      
      if (!response.ok) throw new Error('Failed to save settings');
      return true;
    } catch (error) {
      console.error('Save settings error:', error);
      showDbStatus('Failed to save settings', 'error');
      return false;
    }
  }

  // Save marked day to server (SQLite file)
  async function saveMarkedDayToServer(dateKey, note, color) {
    try {
      const response = await fetch(`${API_BASE}/api/marked-day`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: dateKey, note, color })
      });
      
      if (!response.ok) throw new Error('Failed to save marked day');
      return true;
    } catch (error) {
      console.error('Save marked day error:', error);
      showDbStatus('Failed to save to database', 'error');
      return false;
    }
  }

  // Delete marked day from server (SQLite file)
  async function deleteMarkedDayFromServer(dateKey) {
    try {
      const response = await fetch(`${API_BASE}/api/marked-day/${dateKey}`, {
        method: 'DELETE'
      });
      
      if (!response.ok) throw new Error('Failed to delete marked day');
      return true;
    } catch (error) {
      console.error('Delete marked day error:', error);
      showDbStatus('Failed to delete from database', 'error');
      return false;
    }
  }

  // Export database (download SQLite file)
  async function exportDatabase() {
    try {
      showDbStatus('Exporting database...', 'info');
      
      const response = await fetch(`${API_BASE}/api/database`);
      if (!response.ok) throw new Error('Failed to export database');
      
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `life_in_days_${formatDateForInput(new Date())}.sqlite`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      showDbStatus('Database exported! ✓', 'success');
      setTimeout(() => showDbStatus(''), 3000);
    } catch (error) {
      showDbStatus('Export failed: ' + error.message, 'error');
    }
  }

  // Import database (upload SQLite file)
  async function importDatabase(file) {
    try {
      showDbStatus('Importing database...', 'info');
      
      const arrayBuffer = await file.arrayBuffer();
      
      const response = await fetch(`${API_BASE}/api/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: arrayBuffer
      });
      
      if (!response.ok) throw new Error('Failed to import database');
      
      // Reload data from server
      await loadFromServer();
      
      // Update UI
      if (birthDate) {
        birthdateInput.value = formatDateForInput(birthDate);
        lifeExpectancyInput.value = lifeExpectancy;
        generateChart();
      }
      
      showDbStatus(`Imported! ${Object.keys(markedDays).length} marked days ✓`, 'success');
      setTimeout(() => showDbStatus(''), 3000);
    } catch (error) {
      showDbStatus('Import failed: ' + error.message, 'error');
    }
  }

  // Show database status message
  function showDbStatus(message, type = 'info') {
    dbStatus.textContent = message;
    dbStatus.className = 'db-status ' + type;
  }

  // Event Listeners
  function setupEventListeners() {
    dobForm.addEventListener('submit', handleFormSubmit);
    modalClose.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
    saveNoteBtn.addEventListener('click', saveNote);
    deleteNoteBtn.addEventListener('click', deleteNote);
    
    colorBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        colorBtns.forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        selectedColor = btn.dataset.color;
      });
    });

    // Zoom controls
    zoomSlider.addEventListener('input', handleZoomChange);
    zoomInBtn.addEventListener('click', () => {
      if (currentZoom < 10) {
        currentZoom++;
        zoomSlider.value = currentZoom;
        applyZoom();
      }
    });
    zoomOutBtn.addEventListener('click', () => {
      if (currentZoom > 1) {
        currentZoom--;
        zoomSlider.value = currentZoom;
        applyZoom();
      }
    });

    // Navigation controls
    gotoBtn.addEventListener('click', navigateToDate);
    gotoDateInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') navigateToDate();
    });
    gotoTodayBtn.addEventListener('click', navigateToToday);
    gotoAgeBtn.addEventListener('click', navigateToAge);
    gotoAgeInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') navigateToAge();
    });

    // Database controls
    exportBtn.addEventListener('click', exportDatabase);
    importBtn.addEventListener('click', () => importFile.click());
    importFile.addEventListener('change', (e) => {
      if (e.target.files.length > 0) {
        importDatabase(e.target.files[0]);
        e.target.value = ''; // Reset file input
      }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal();
      // Zoom with + and - keys (when not in input)
      if (document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
        if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          zoomInBtn.click();
        } else if (e.key === '-') {
          e.preventDefault();
          zoomOutBtn.click();
        } else if (e.key === 't' || e.key === 'T') {
          e.preventDefault();
          navigateToToday();
        }
      }
    });

    // Mouse wheel zoom
    chartContainer.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (e.deltaY < 0 && currentZoom < 10) {
          currentZoom++;
          zoomSlider.value = currentZoom;
          applyZoom();
        } else if (e.deltaY > 0 && currentZoom > 1) {
          currentZoom--;
          zoomSlider.value = currentZoom;
          applyZoom();
        }
      }
    });
  }

  // Handle form submission
  async function handleFormSubmit(e) {
    e.preventDefault();
    birthDate = new Date(birthdateInput.value);
    lifeExpectancy = parseInt(lifeExpectancyInput.value);
    
    const saved = await saveSettingsToServer();
    if (saved) {
      showDbStatus('Settings saved to life_in_days.sqlite ✓', 'success');
      setTimeout(() => showDbStatus(''), 2000);
    }
    generateChart();
  }

  // Generate the life chart
  function generateChart() {
    chart.innerHTML = '';
    yAxisLabels.innerHTML = '';
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const totalDays = lifeExpectancy * 365;
    const daysPerRow = 365;
    const totalRows = lifeExpectancy;
    
    // Calculate days lived
    const msPerDay = 24 * 60 * 60 * 1000;
    const daysLived = Math.floor((today - birthDate) / msPerDay);
    const daysRemaining = Math.max(0, totalDays - daysLived);
    const percentLived = ((daysLived / totalDays) * 100).toFixed(1);
    
    // Update stats
    document.getElementById('daysLived').textContent = daysLived.toLocaleString();
    document.getElementById('daysRemaining').textContent = daysRemaining.toLocaleString();
    document.getElementById('percentLived').textContent = percentLived + '%';
    updateMarkedDaysCount();
    
    // Generate rows (years)
    for (let year = 0; year < totalRows; year++) {
      // Y-axis label
      const labelDiv = document.createElement('div');
      labelDiv.className = 'y-axis-label';
      if (year % 5 === 0) {
        labelDiv.textContent = year;
        labelDiv.classList.add('visible');
      }
      yAxisLabels.appendChild(labelDiv);
      
      // Create year row
      const yearRow = document.createElement('div');
      yearRow.className = 'year-row';
      
      for (let day = 0; day < daysPerRow; day++) {
        const dayIndex = year * daysPerRow + day;
        const dayDate = new Date(birthDate);
        dayDate.setDate(dayDate.getDate() + dayIndex);
        
        const dayEl = document.createElement('div');
        dayEl.className = 'day';
        dayEl.dataset.index = dayIndex;
        dayEl.dataset.date = dayDate.toISOString().split('T')[0];
        
        // Determine day state
        if (isSameDay(dayDate, today)) {
          dayEl.classList.add('today');
        } else if (dayDate < today) {
          dayEl.classList.add('past');
        } else {
          dayEl.classList.add('future');
        }
        
        // Check if marked
        const dateKey = dayDate.toISOString().split('T')[0];
        if (markedDays[dateKey]) {
          dayEl.classList.add('marked');
          dayEl.style.background = markedDays[dateKey].color;
        }
        
        // Event listeners
        dayEl.addEventListener('click', () => openModal(dayIndex, dayDate));
        dayEl.addEventListener('mouseenter', (e) => showTooltip(e, dayDate, dayIndex));
        dayEl.addEventListener('mouseleave', hideTooltip);
        
        yearRow.appendChild(dayEl);
      }
      
      chart.appendChild(yearRow);
    }
    
    // Show chart and stats
    chartContainer.style.display = 'flex';
    stats.style.display = 'flex';
    controls.style.display = 'flex';
    
    // Apply current zoom
    applyZoom();
    
    // Scroll to today
    setTimeout(() => navigateToToday(false), 100);
  }

  // Zoom functions
  function handleZoomChange() {
    currentZoom = parseInt(zoomSlider.value);
    applyZoom();
  }

  function applyZoom() {
    const daySize = currentZoom;
    const dayGap = Math.max(1, Math.floor(currentZoom / 3));
    const labelSize = 0.5 + (currentZoom * 0.1);
    
    chart.style.setProperty('--day-size', `${daySize}px`);
    chart.style.setProperty('--day-gap', `${dayGap}px`);
    yAxisLabels.style.setProperty('--day-size', `${daySize}px`);
    yAxisLabels.style.setProperty('--day-gap', `${dayGap}px`);
    yAxisLabels.style.setProperty('--label-size', `${labelSize}rem`);
    
    zoomLevelEl.textContent = `${currentZoom}x`;
  }

  // Navigation functions
  function navigateToDate() {
    if (!gotoDateInput.value || !birthDate) return;
    
    const targetDate = new Date(gotoDateInput.value);
    const msPerDay = 24 * 60 * 60 * 1000;
    const dayIndex = Math.floor((targetDate - birthDate) / msPerDay);
    
    scrollToDayIndex(dayIndex, true);
  }

  function navigateToToday(highlight = true) {
    if (!birthDate) return;
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const msPerDay = 24 * 60 * 60 * 1000;
    const dayIndex = Math.floor((today - birthDate) / msPerDay);
    
    scrollToDayIndex(dayIndex, highlight);
  }

  function navigateToAge() {
    if (!gotoAgeInput.value || !birthDate) return;
    
    const age = parseInt(gotoAgeInput.value);
    const dayIndex = age * 365; // Start of that year
    
    scrollToDayIndex(dayIndex, true);
  }

  function scrollToDayIndex(dayIndex, highlight = true) {
    const dayEl = chart.querySelector(`[data-index="${dayIndex}"]`);
    
    if (dayEl) {
      // Scroll the element into view
      dayEl.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
        inline: 'center'
      });
      
      // Add highlight effect
      if (highlight) {
        dayEl.classList.add('highlight');
        setTimeout(() => {
          dayEl.classList.remove('highlight');
        }, 4500);
      }
    } else {
      // Day is out of range - show message
      const totalDays = lifeExpectancy * 365;
      if (dayIndex < 0) {
        alert('This date is before your birth date!');
      } else if (dayIndex >= totalDays) {
        alert('This date is beyond your life expectancy range.');
      }
    }
  }

  // Check if two dates are the same day
  function isSameDay(d1, d2) {
    return d1.getFullYear() === d2.getFullYear() &&
           d1.getMonth() === d2.getMonth() &&
           d1.getDate() === d2.getDate();
  }

  // Open modal for a day
  function openModal(dayIndex, date) {
    currentDayIndex = dayIndex;
    const dateKey = date.toISOString().split('T')[0];
    const existingMark = markedDays[dateKey];
    
    const today = new Date();
    const age = Math.floor((date - birthDate) / (365.25 * 24 * 60 * 60 * 1000));
    
    modalTitle.textContent = existingMark ? 'Edit Day' : 'Mark This Day';
    modalDate.innerHTML = `
      <strong>${formatDate(date)}</strong><br>
      Age: ${age} years old
      ${isSameDay(date, today) ? ' • <span style="color: #ff6b6b;">Today!</span>' : ''}
    `;
    
    dayNoteInput.value = existingMark ? existingMark.note : '';
    
    // Set selected color
    selectedColor = existingMark ? existingMark.color : '#ff6b6b';
    colorBtns.forEach(btn => {
      btn.classList.toggle('selected', btn.dataset.color === selectedColor);
    });
    
    deleteNoteBtn.style.display = existingMark ? 'block' : 'none';
    
    modal.classList.add('active');
    dayNoteInput.focus();
  }

  // Close modal
  function closeModal() {
    modal.classList.remove('active');
    currentDayIndex = null;
  }

  // Save note
  async function saveNote() {
    if (currentDayIndex === null) return;
    
    const dayDate = new Date(birthDate);
    dayDate.setDate(dayDate.getDate() + currentDayIndex);
    const dateKey = dayDate.toISOString().split('T')[0];
    
    markedDays[dateKey] = {
      note: dayNoteInput.value,
      color: selectedColor,
      date: dateKey
    };
    
    const saved = await saveMarkedDayToServer(dateKey, dayNoteInput.value, selectedColor);
    updateDayElement(currentDayIndex, dateKey);
    updateMarkedDaysCount();
    closeModal();
    
    if (saved) {
      showDbStatus('Saved to life_in_days.sqlite ✓', 'success');
      setTimeout(() => showDbStatus(''), 2000);
    }
  }

  // Delete note
  async function deleteNote() {
    if (currentDayIndex === null) return;
    
    const dayDate = new Date(birthDate);
    dayDate.setDate(dayDate.getDate() + currentDayIndex);
    const dateKey = dayDate.toISOString().split('T')[0];
    
    delete markedDays[dateKey];
    
    const deleted = await deleteMarkedDayFromServer(dateKey);
    updateDayElement(currentDayIndex, dateKey);
    updateMarkedDaysCount();
    closeModal();
    
    if (deleted) {
      showDbStatus('Deleted from life_in_days.sqlite ✓', 'success');
      setTimeout(() => showDbStatus(''), 2000);
    }
  }

  // Update a specific day element
  function updateDayElement(dayIndex, dateKey) {
    const dayEl = chart.querySelector(`[data-index="${dayIndex}"]`);
    if (!dayEl) return;
    
    const mark = markedDays[dateKey];
    
    if (mark) {
      dayEl.classList.add('marked');
      dayEl.style.background = mark.color;
    } else {
      dayEl.classList.remove('marked');
      dayEl.style.background = '';
      
      // Restore original state color
      const dayDate = new Date(birthDate);
      dayDate.setDate(dayDate.getDate() + dayIndex);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      if (isSameDay(dayDate, today)) {
        dayEl.style.background = '#ff6b6b';
      } else if (dayDate < today) {
        dayEl.style.background = '#4ecdc4';
      } else {
        dayEl.style.background = '#2a2a4a';
      }
    }
  }

  // Update marked days count
  function updateMarkedDaysCount() {
    document.getElementById('markedDays').textContent = Object.keys(markedDays).length;
  }

  // Show tooltip
  function showTooltip(e, date, dayIndex) {
    const dateKey = date.toISOString().split('T')[0];
    const mark = markedDays[dateKey];
    const age = Math.floor(dayIndex / 365);
    const dayOfYear = (dayIndex % 365) + 1;
    
    let html = `<div class="tooltip-date">${formatDate(date)}</div>`;
    html += `<div class="tooltip-age">Age ${age}, Day ${dayOfYear} of year</div>`;
    
    if (mark && mark.note) {
      html += `<div class="tooltip-note">"${mark.note}"</div>`;
    }
    
    tooltip.innerHTML = html;
    tooltip.classList.add('visible');
    
    // Position tooltip
    const rect = e.target.getBoundingClientRect();
    let left = rect.left + rect.width / 2;
    let top = rect.top - 10;
    
    // Adjust if tooltip goes off screen
    const tooltipRect = tooltip.getBoundingClientRect();
    if (left + tooltipRect.width / 2 > window.innerWidth) {
      left = window.innerWidth - tooltipRect.width - 10;
    }
    if (left - tooltipRect.width / 2 < 0) {
      left = tooltipRect.width / 2 + 10;
    }
    if (top - tooltipRect.height < 0) {
      top = rect.bottom + 10;
    } else {
      top = top - tooltipRect.height;
    }
    
    tooltip.style.left = left + 'px';
    tooltip.style.top = top + 'px';
  }

  // Hide tooltip
  function hideTooltip() {
    tooltip.classList.remove('visible');
  }

  // Format date for display
  function formatDate(date) {
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    return date.toLocaleDateString('en-US', options);
  }

  // Format date for input
  function formatDateForInput(date) {
    return date.toISOString().split('T')[0];
  }

  // Initialize the app
  init();
})();
