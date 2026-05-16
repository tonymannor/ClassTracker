let classes = {};

document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.local.get(['classes'], (result) => {
    if (chrome.runtime.lastError) {
      showError('Could not load saved data: ' + chrome.runtime.lastError.message);
      return;
    }
    if (result.classes) {
      classes = result.classes;
      renderClasses();
    }
  });

  document.getElementById('addClass').addEventListener('click', () => {
    const className = document.getElementById('className').value.trim();
    if (!className) return;
    if (Object.prototype.hasOwnProperty.call(classes, className)) {
      showError('A class with that name already exists.');
      return;
    }
    classes[className] = {
      students: {},
      created: new Date().toISOString()
    };
    saveData();
    renderClasses();
    document.getElementById('className').value = '';
  });

  document.getElementById('exportData').addEventListener('click', exportToCSV);
});

function el(tag, props, children) {
  const node = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (k === 'className') node.className = v;
      else if (k === 'text') node.textContent = v;
      else node.setAttribute(k, v);
    }
  }
  if (children) {
    for (const child of children) {
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
  }
  return node;
}

function renderClasses() {
  const container = document.getElementById('classes');
  container.replaceChildren();

  Object.keys(classes).forEach(className => {
    const classDiv = el('div', { className: 'class-container' });

    const classNameDisplay = el('h3', { className: 'class-name-display', text: className });
    const editIcon = el('span', { className: 'edit-icon', text: '✏️', title: 'Rename class' });
    const titleWrap = el('div', { className: 'class-title' }, [classNameDisplay, editIcon]);

    const studentInput = el('input', { type: 'text', placeholder: 'Add student', className: 'student-input' });
    const addStudentBtn = el('button', { className: 'add-student', text: 'Add' });
    const deleteClassBtn = el('button', { className: 'delete-class', text: 'Delete Class' });
    const headerControls = el('div', null, [studentInput, addStudentBtn, deleteClassBtn]);

    const header = el('div', { className: 'class-header' }, [titleWrap, headerControls]);

    const startAllBtn = el('button', { className: 'start-all-btn', text: 'Start All' });
    const stopAllBtn = el('button', { className: 'stop-all-btn', text: 'Stop All' });
    const controlButtons = el('div', { className: 'control-buttons' }, [startAllBtn, stopAllBtn]);

    classDiv.appendChild(header);
    classDiv.appendChild(controlButtons);

    const studentList = el('div');
    Object.keys(classes[className].students).forEach(student => {
      studentList.appendChild(createStudentRow(className, student));
    });
    classDiv.appendChild(studentList);

    editIcon.addEventListener('click', () => {
      const currentName = classNameDisplay.textContent;
      const input = el('input', { type: 'text' });
      input.value = currentName;
      input.style.width = '150px';
      classNameDisplay.replaceWith(input);
      input.focus();

      input.addEventListener('blur', () => {
        const newName = input.value.trim();
        if (newName && newName !== currentName) {
          if (Object.prototype.hasOwnProperty.call(classes, newName)) {
            showError('A class with that name already exists.');
            input.replaceWith(classNameDisplay);
            return;
          }
          classes[newName] = classes[currentName];
          delete classes[currentName];
          saveData();
          renderClasses();
        } else {
          input.replaceWith(classNameDisplay);
        }
      });

      input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') input.blur();
      });
    });

    startAllBtn.addEventListener('click', () => {
      Object.keys(classes[className].students).forEach(studentName => {
        const student = classes[className].students[studentName];
        if (!student.currentSession) {
          student.currentSession = new Date().toISOString();
        }
      });
      saveData();
      renderClasses();
    });

    stopAllBtn.addEventListener('click', () => {
      Object.keys(classes[className].students).forEach(studentName => {
        const student = classes[className].students[studentName];
        if (student.currentSession) {
          student.sessions.push({
            start: student.currentSession,
            end: new Date().toISOString()
          });
          student.currentSession = null;
        }
      });
      saveData();
      renderClasses();
    });

    addStudentBtn.addEventListener('click', () => {
      const studentName = studentInput.value.trim();
      if (!studentName) return;
      if (Object.prototype.hasOwnProperty.call(classes[className].students, studentName)) {
        showError('A student with that name already exists in this class.');
        return;
      }
      classes[className].students[studentName] = {
        sessions: [],
        currentSession: null
      };
      saveData();
      studentList.appendChild(createStudentRow(className, studentName));
      studentInput.value = '';
    });

    deleteClassBtn.addEventListener('click', () => {
      delete classes[className];
      saveData();
      renderClasses();
    });

    container.appendChild(classDiv);
  });
}

function createStudentRow(className, studentName) {
  const student = classes[className].students[studentName];
  const isTracking = student.currentSession !== null;

  const nameSpan = el('span', { text: studentName });
  const timerSpan = el('span', { className: 'timer', text: calculateTotalTime(student.sessions) });
  const toggleBtn = el('button', { className: 'toggle-timer', text: isTracking ? 'Stop' : 'Start' });
  const removeBtn = el('button', { className: 'remove-student', text: 'Remove' });
  const buttonGroup = el('div', { className: 'button-group' }, [toggleBtn, removeBtn]);

  const row = el('div', { className: 'student-row' }, [nameSpan, timerSpan, buttonGroup]);

  toggleBtn.addEventListener('click', () => {
    const s = classes[className].students[studentName];
    if (s.currentSession) {
      s.sessions.push({ start: s.currentSession, end: new Date().toISOString() });
      s.currentSession = null;
      toggleBtn.textContent = 'Start';
    } else {
      s.currentSession = new Date().toISOString();
      toggleBtn.textContent = 'Stop';
    }
    saveData();
    timerSpan.textContent = calculateTotalTime(s.sessions);
  });

  removeBtn.addEventListener('click', () => {
    delete classes[className].students[studentName];
    saveData();
    row.remove();
  });

  return row;
}

function calculateTotalTime(sessions) {
  let total = 0;
  sessions.forEach(session => {
    const start = new Date(session.start);
    const end = new Date(session.end);
    if (!isNaN(start) && !isNaN(end) && end > start) total += end - start;
  });
  return formatTime(total);
}

function formatTime(ms) {
  const hours = Math.floor(ms / (1000 * 60 * 60));
  const minutes = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
  return `${hours}h ${minutes}m`;
}

function saveData() {
  chrome.storage.local.set({ classes }, () => {
    if (chrome.runtime.lastError) {
      showError('Could not save: ' + chrome.runtime.lastError.message);
    }
  });
}

// RFC 4180 CSV escaping + prevent CSV-injection formula execution.
function csvField(value) {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function exportToCSV() {
  try {
    const rows = ['Class,Student,Session Start,Session End,Duration (minutes)'];
    Object.keys(classes).forEach(className => {
      Object.keys(classes[className].students).forEach(studentName => {
        const student = classes[className].students[studentName];
        student.sessions.forEach(session => {
          const start = new Date(session.start);
          const end = new Date(session.end);
          const duration = (end - start) / (1000 * 60);
          rows.push([
            csvField(className),
            csvField(studentName),
            csvField(session.start),
            csvField(session.end),
            csvField(duration)
          ].join(','));
        });
      });
    });

    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    showError('Export failed: ' + (err && err.message ? err.message : 'unknown error'));
  }
}

function showError(message) {
  let banner = document.getElementById('error-banner');
  if (!banner) {
    banner = el('div', { id: 'error-banner' });
    banner.style.cssText = 'background:#fee;color:#900;padding:8px;margin-bottom:8px;border:1px solid #f99;border-radius:4px;font-size:12px;';
    document.body.insertBefore(banner, document.body.firstChild);
  }
  banner.textContent = message;
  setTimeout(() => { if (banner) banner.remove(); }, 5000);
}
