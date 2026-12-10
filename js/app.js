
const API_URL = window.MOTORIS_API_URL;
const TOKEN_KEY = window.MOTORIS_TOKEN_KEY;
const USER_KEY = window.MOTORIS_USER_KEY;

// Safely display text in HTML
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

// Check whether the user is logged in
function requireAuth() {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const storedUser = sessionStorage.getItem(USER_KEY);

  if (!token || !storedUser) {
    window.location.href = 'index.html';
    return null;
  }

  try {
    return JSON.parse(storedUser);
  } catch (error) {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    window.location.href = 'index.html';
    return null;
  }
}

// Send authenticated requests to the backend
async function api(path, options = {}) {
  const token = sessionStorage.getItem(TOKEN_KEY);

  if (!token) {
    window.location.href = 'index.html';
    throw new Error('Your session has expired. Please sign in again.');
  }

  const response = await fetch(`${API_URL}/api${path}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  });

  let data = {};

  try {
    data = await response.json();
  } catch (error) {
    data = {};
  }

  if (response.status === 401) {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    window.location.href = 'index.html';
    throw new Error('Your session has expired. Please sign in again.');
  }

  if (!response.ok) {
    throw new Error(data.message || `Request failed (${response.status})`);
  }

  return data;
}

// Display the sidebar
function renderSidebar(user, currentPage) {
  const sidebar = document.getElementById('sidebar');

  if (!sidebar) return;

  sidebar.innerHTML = `
    <div class="sidebar-brand">
      <h2>Motoris</h2>
      <p>Vehicle Management System</p>
    </div>

    <div class="sidebar-user">
      <strong>${esc(user.name)}</strong>
      <small>${esc(user.role)}</small>
    </div>

    <nav class="sidebar-nav">
      <a href="dashboard.html"
         class="${currentPage === 'dashboard.html' ? 'active' : ''}">
         Dashboard
      </a>
    </nav>

    <button type="button" class="logout-btn" id="logoutButton">
      Sign out
    </button>
  `;

  document.getElementById('logoutButton').addEventListener('click', () => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    window.location.href = 'index.html';
  });
}
