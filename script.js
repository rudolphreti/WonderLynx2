document.addEventListener('DOMContentLoaded', function () {
  // Global variables
  let allActivities = [];
  let filteredActivities = [];
  let allTags = [];
  let selectedTags = [];
  let currentPage = 0;
  const pageSize = 32; // Number of activities per page

  // DOM elements
  const searchInput = document.getElementById('search-input');
  const searchButton = document.getElementById('search-button');
  const activitiesGrid = document.getElementById('activities-grid');
  const loadMoreButton = document.getElementById('load-more');
  const detailView = document.getElementById('detail-view');
  const resultsContainer = document.getElementById('results-container');
  const backButton = document.getElementById('back-button');
  const activityDetailContent = document.getElementById(
    'activity-detail-content'
  );
  const resultsTitle = document.getElementById('results-title');
  const tagsSidebar = document.getElementById('tags-sidebar');
  const tagsContainer = document.getElementById('tags-container');
  const toggleTagsBtn = document.getElementById('toggle-tags');
  const closeSidebarBtn = document.getElementById('close-sidebar');
  const overlay = document.getElementById('overlay');
  const tagSearch = document.getElementById('tag-search');
  const activeTagsContainer = document.getElementById('active-tags');
  const clearTagsBtn = document.getElementById('clear-tags');
  const contentWrapper = document.getElementById('content-wrapper');

  // URL parameter functions for navigation
  function getActivityIdFromUrl() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('id');
  }

  function setActivityIdInUrl(id) {
    const url = new URL(window.location);
    url.searchParams.set('id', id);
    window.history.pushState({}, '', url);
  }

  function clearActivityIdFromUrl() {
    const url = new URL(window.location);
    url.searchParams.delete('id');
    window.history.pushState({}, '', url);
  }

  // Generate unique ID for an activity
  function generateActivityId(activity, index) {
    const sanitizedTitle = activity.title
      .toLowerCase()
      .replace(/[^\w\s-]/g, '') // Remove special characters
      .replace(/\s+/g, '-'); // Replace spaces with hyphens

    return `activity-${sanitizedTitle}-${index}`;
  }

  // Extract tags from benefits text
  function extractTagsFromBenefits(benefitsText) {
    if (!benefitsText) return [];

    // Split by commas and other separators
    const tags = benefitsText
      .split(/[,;.]/)
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0);

    return tags;
  }

  // Load data from JSON file
  fetch('data.json')
    .then((response) => response.json())
    .then((data) => {
      // Process activities
      if (data.activities) {
        // Data is already in the new format
        allActivities = data.activities.map((activity, index) => {
          // Add ID if not present
          if (!activity.id) {
            activity.id = generateActivityId(activity, index);
          }
          return activity;
        });

        // Use provided tags or extract them from existing data
        if (data.allTags) {
          allTags = data.allTags;
        } else {
          // Extract unique tags
          const tagSet = new Set();
          allActivities.forEach((activity) => {
            if (activity.tags && Array.isArray(activity.tags)) {
              activity.tags.forEach((tag) => tagSet.add(tag));
            } else if (activity.benefits) {
              // Extract tags from benefits if tags array is not present
              const extractedTags = extractTagsFromBenefits(activity.benefits);
              activity.tags = extractedTags;
              extractedTags.forEach((tag) => tagSet.add(tag));
            }
          });

          // Convert Set to sorted Array
          allTags = Array.from(tagSet).sort((a, b) =>
            a.localeCompare(b, 'de', { sensitivity: 'base' })
          );
        }
      } else if (data.pedagogicalOffers) {
        // Convert from old structure to new structure
        allActivities = [];
        const tagSet = new Set();

        data.pedagogicalOffers.forEach((category) => {
          category.activities.forEach((activity, index) => {
            // Extract tags from benefits
            const benefitTags = extractTagsFromBenefits(activity.benefits);

            // Add category as a tag
            benefitTags.push(category.title);

            // Add unique tags to the set
            benefitTags.forEach((tag) => tagSet.add(tag));

            // Create activity with new structure
            allActivities.push({
              id: generateActivityId(activity, allActivities.length),
              title: activity.title,
              description: activity.description,
              materials: activity.materials,
              benefits: activity.benefits,
              tags: benefitTags,
              images: activity.images || [],
            });
          });
        });

        // Sort tags alphabetically
        allTags = Array.from(tagSet).sort((a, b) =>
          a.localeCompare(b, 'de', { sensitivity: 'base' })
        );
      }

      // Initially show all activities or specific activity if ID is in URL
      filteredActivities = allActivities.slice();

      // Populate tags sidebar
      populateTagsSidebar();

      // Check if a specific activity is requested in the URL
      const activityId = getActivityIdFromUrl();
      if (activityId) {
        const activity = allActivities.find((a) => a.id === activityId);
        if (activity) {
          displayActivityDetail(activity);
        } else {
          updateResults();
        }
      } else {
        updateResults();
      }

      // Set up event listeners
      setupEventListeners();
    })
    .catch((error) => {
      console.error('Error loading data:', error);
    });

  // Populate tags sidebar
  // Populate tags sidebar
  function populateTagsSidebar() {
    tagsContainer.innerHTML = '';

    // Count activities for each tag
    const tagCounts = {};
    allTags.forEach((tag) => {
      tagCounts[tag] = allActivities.filter(
        (activity) => activity.tags && activity.tags.includes(tag)
      ).length;
    });

    // Create tag elements
    allTags.forEach((tag) => {
      const isSelected = selectedTags.includes(tag);

      const tagItem = document.createElement('div');
      tagItem.className = 'tag-item';
      tagItem.innerHTML = `
      <input type="checkbox" class="tag-checkbox" id="tag-${tag.replace(
        /\s+/g,
        '-'
      )}" ${isSelected ? 'checked' : ''}>
      <label for="tag-${tag.replace(/\s+/g, '-')}">${tag}</label>
      <span class="tag-count">${tagCounts[tag]}</span>
    `;

      // Add event listener to checkbox
      const checkbox = tagItem.querySelector('.tag-checkbox');
      checkbox.addEventListener('change', function () {
        if (this.checked) {
          selectedTags.push(tag);
        } else {
          selectedTags = selectedTags.filter((t) => t !== tag);
        }

        updateActiveTagsDisplay();
        currentPage = 0;
        updateResults(); // Dies aktualisiert auch updateConnectedTags()
      });

      tagsContainer.appendChild(tagItem);
    });

    // Initial update of connected tags
    if (selectedTags.length > 0) {
      updateConnectedTags();
    }
  }

  // Update display of active tags
  function updateActiveTagsDisplay() {
    activeTagsContainer.innerHTML = '';

    if (selectedTags.length === 0) {
      return;
    }

    selectedTags.forEach((tag) => {
      const tagElement = document.createElement('div');
      tagElement.className = 'active-tag';
      tagElement.innerHTML = `
      ${tag}
      <span class="remove-tag"><i class="fas fa-times"></i></span>
    `;

      // Add event listener to remove tag
      tagElement
        .querySelector('.remove-tag')
        .addEventListener('click', function () {
          selectedTags = selectedTags.filter((t) => t !== tag);

          // Update checkbox in sidebar
          const checkbox = document.getElementById(
            `tag-${tag.replace(/\s+/g, '-')}`
          );
          if (checkbox) {
            checkbox.checked = false;
          }

          updateActiveTagsDisplay();
          currentPage = 0;
          updateResults(); // Dies aktualisiert auch updateConnectedTags()
        });

      activeTagsContainer.appendChild(tagElement);
    });
  }

  // Update display of active tags
  function updateActiveTagsDisplay() {
    activeTagsContainer.innerHTML = '';

    if (selectedTags.length === 0) {
      return;
    }

    selectedTags.forEach((tag) => {
      const tagElement = document.createElement('div');
      tagElement.className = 'active-tag';
      tagElement.innerHTML = `
        ${tag}
        <span class="remove-tag"><i class="fas fa-times"></i></span>
      `;

      // Add event listener to remove tag
      tagElement
        .querySelector('.remove-tag')
        .addEventListener('click', function () {
          selectedTags = selectedTags.filter((t) => t !== tag);

          // Update checkbox in sidebar
          const checkbox = document.getElementById(
            `tag-${tag.replace(/\s+/g, '-')}`
          );
          if (checkbox) {
            checkbox.checked = false;
          }

          updateActiveTagsDisplay();
          currentPage = 0;
          updateResults();
        });

      activeTagsContainer.appendChild(tagElement);
    });
  }

  // Set up event listeners
  function setupEventListeners() {
    // Search function
    searchInput.addEventListener('input', function () {
      currentPage = 0;
      updateResults();

      // If search changes, return to overview
      if (detailView.classList.contains('hidden') === false) {
        clearActivityIdFromUrl();
        resultsContainer.classList.remove('hidden');
        detailView.classList.add('hidden');
      }
    });

    searchButton.addEventListener('click', function () {
      currentPage = 0;
      updateResults();

      // If search button is clicked, return to overview
      if (detailView.classList.contains('hidden') === false) {
        clearActivityIdFromUrl();
        resultsContainer.classList.remove('hidden');
        detailView.classList.add('hidden');
      }
    });

    // "Load more" button
    loadMoreButton.addEventListener('click', function () {
      currentPage++;
      displayActivities(false);
    });

    // Back to overview
    backButton.addEventListener('click', function () {
      detailView.classList.add('hidden');
      resultsContainer.classList.remove('hidden');
      clearActivityIdFromUrl();
    });

    // Toggle sidebar
    toggleTagsBtn.addEventListener('click', function () {
      tagsSidebar.classList.toggle('active');
      overlay.classList.toggle('active');
      contentWrapper.classList.toggle('sidebar-open');
    });

    // Close sidebar
    closeSidebarBtn.addEventListener('click', function () {
      tagsSidebar.classList.remove('active');
      overlay.classList.remove('active');
      contentWrapper.classList.remove('sidebar-open');
    });

    // Overlay click to close sidebar
    overlay.addEventListener('click', function () {
      tagsSidebar.classList.remove('active');
      overlay.classList.remove('active');
      contentWrapper.classList.remove('sidebar-open');
    });

    // Filter tags in sidebar
    tagSearch.addEventListener('input', function () {
      const searchTerm = this.value.toLowerCase();
      const tagItems = tagsContainer.querySelectorAll('.tag-item');

      tagItems.forEach((item) => {
        const tagName = item.querySelector('label').textContent.toLowerCase();
        if (tagName.includes(searchTerm)) {
          item.style.display = 'flex';
        } else {
          item.style.display = 'none';
        }
      });
    });

    // Clear all selected tags
    clearTagsBtn.addEventListener('click', function () {
      selectedTags = [];

      // Uncheck all checkboxes
      const checkboxes = document.querySelectorAll('.tag-checkbox');
      checkboxes.forEach((checkbox) => {
        checkbox.checked = false;
      });

      // Show all tags again
      const tagItems = tagsContainer.querySelectorAll('.tag-item');
      tagItems.forEach((item) => {
        item.style.display = 'flex';
      });

      updateActiveTagsDisplay();
      currentPage = 0;
      updateResults();
    });

    // Popstate event for browser back button
    window.addEventListener('popstate', function () {
      const activityId = getActivityIdFromUrl();
      if (activityId) {
        const activity = allActivities.find((a) => a.id === activityId);
        if (activity) {
          displayActivityDetail(activity);
        } else {
          resultsContainer.classList.remove('hidden');
          detailView.classList.add('hidden');
        }
      } else {
        resultsContainer.classList.remove('hidden');
        detailView.classList.add('hidden');
      }
    });
  } // Ende der setupEventListeners-Funktion

  // Update results (search + filter)
  // Update results (search + filter)
  function updateResults() {
    const searchTerm = searchInput.value.toLowerCase().trim();

    // Apply tag filters first
    let results = allActivities;

    if (selectedTags.length > 0) {
      results = allActivities.filter((activity) =>
        selectedTags.every(
          (tag) => activity.tags && activity.tags.includes(tag)
        )
      );
    }

    // Then apply search filter
    if (searchTerm) {
      results = results.filter(
        (activity) =>
          activity.title.toLowerCase().includes(searchTerm) ||
          activity.description.toLowerCase().includes(searchTerm) ||
          (activity.tags &&
            activity.tags.some((tag) => tag.toLowerCase().includes(searchTerm)))
      );
    }

    filteredActivities = results;

    // Update connected tags visibility
    updateConnectedTags();

    // Update display
    const countText =
      selectedTags.length > 0
        ? `Gefundene Aktivitäten (${results.length})`
        : `Alle Aktivitäten (${results.length})`;

    resultsTitle.textContent = countText;

    // Show activities
    displayActivities(true, results);
  }

  // Show activities in the overview
  function displayActivities(reset = false, activities = filteredActivities) {
    // Clear grid on reset
    if (reset) {
      activitiesGrid.innerHTML = '';
    }

    // Calculate which activities to show
    const startIndex = reset ? 0 : currentPage * pageSize;
    const endIndex = Math.min(startIndex + pageSize, activities.length);
    const activitiesToShow = activities.slice(startIndex, endIndex);

    // Hide "load more" button if no more activities
    if (endIndex >= activities.length) {
      loadMoreButton.style.display = 'none';
    } else {
      loadMoreButton.style.display = 'block';
    }

    // No results message
    if (activities.length === 0) {
      const noResults = document.createElement('div');
      noResults.className = 'no-results';
      noResults.textContent = 'Keine Aktivitäten gefunden.';
      activitiesGrid.appendChild(noResults);
      loadMoreButton.style.display = 'none';
      return;
    }

    // Create activity cards
    activitiesToShow.forEach((activity) => {
      const card = document.createElement('div');
      card.className = 'activity-card';

      // Determine if an image should be shown
      let imageHTML = '';
      if (activity.images && activity.images.length > 0) {
        imageHTML = `
        <div class="activity-image">
          <img src="images/${activity.images[0]}" alt="${activity.title}">
        </div>
      `;
      } else {
        // If no image is available, show a gray background
        imageHTML = `<div class="activity-image empty-background"></div>`;
      }

      // Create tags HTML
      let tagsHTML = '';
      if (activity.tags && activity.tags.length > 0) {
        // Show max 3 tags in the card
        const displayTags = activity.tags.slice(0, 3);
        tagsHTML = '<div class="activity-tags">';
        displayTags.forEach((tag) => {
          tagsHTML += `<span class="tag-badge">${tag}</span>`;
        });
        if (activity.tags.length > 3) {
          tagsHTML += `<span class="tag-badge">+${
            activity.tags.length - 3
          }</span>`;
        }
        tagsHTML += '</div>';
      }

      // Display image, title and tags in the card
      card.innerHTML = `
      ${imageHTML}
      <div class="activity-info">
        <h3>${activity.title}</h3>
        ${tagsHTML}
      </div>
    `;

      // Click event for detail view
      card.addEventListener('click', function () {
        // Set activity ID in URL and show detail view
        setActivityIdInUrl(activity.id);
        displayActivityDetail(activity);

        // Hide search results
        resultsContainer.classList.add('hidden');
      });

      activitiesGrid.appendChild(card);
    });
  }

  // Display detail view for an activity
  function displayActivityDetail(activity) {
    // Create photo gallery with lightbox functionality
    let photoGalleryHTML = '';

    if (activity.images && activity.images.length > 0) {
      // Container for all images
      photoGalleryHTML = `<div class="gallery-container">`;

      // Add all available images with fixed height and original aspect ratio
      for (let i = 0; i < activity.images.length; i++) {
        photoGalleryHTML += `
        <a href="images/${
          activity.images[i]
        }" class="gallery-item" data-lightbox="activity-gallery" data-title="${
          activity.title
        } - Bild ${i + 1}">
          <img src="images/${activity.images[i]}" alt="${
          activity.title
        } - Bild ${i + 1}" class="gallery-image">
        </a>
      `;
      }

      photoGalleryHTML += '</div>';
    } else {
      // If no images are available, show a placeholder
      photoGalleryHTML = `
      <div class="no-images-message">
        <p><i class="fas fa-image"></i> Keine Bilder verfügbar</p>
      </div>
    `;
    }

    // Create tags HTML
    let tagsHTML = '';
    if (activity.tags && activity.tags.length > 0) {
      tagsHTML = '<div class="detail-tags">';
      activity.tags.forEach((tag) => {
        tagsHTML += `<div class="detail-tag" data-tag="${tag}">${tag}</div>`;
      });
      tagsHTML += '</div>';
    }

    // Generate content for detail view
    activityDetailContent.innerHTML = `
    <h1>${activity.title}</h1>
    ${tagsHTML}
    <div class="detail-section">
      ${photoGalleryHTML}
    </div>
    <div class="detail-section">
      <h2>Beschreibung</h2>
      <p>${activity.description}</p>
    </div>
    
    <div class="detail-section">
      <h2>Materialien</h2>
      <p>${activity.materials}</p>
    </div>
    
    <div class="detail-section">
      <h2>Vorteile</h2>
      <p>${activity.benefits}</p>
    </div>
    
    
  `;

    // Add event listeners to tags
    const tagElements = activityDetailContent.querySelectorAll('.detail-tag');
    tagElements.forEach((tagElement) => {
      tagElement.addEventListener('click', function () {
        const tag = this.getAttribute('data-tag');

        // If tag is not already selected, add it
        if (!selectedTags.includes(tag)) {
          selectedTags.push(tag);

          // Check the corresponding checkbox in sidebar
          const checkbox = document.getElementById(
            `tag-${tag.replace(/\s+/g, '-')}`
          );
          if (checkbox) {
            checkbox.checked = true;
          }

          updateActiveTagsDisplay();

          // Close detail view and show filtered results
          detailView.classList.add('hidden');
          resultsContainer.classList.remove('hidden');
          clearActivityIdFromUrl();

          currentPage = 0;
          updateResults();
        }
      });
    });

    // Initialize lightbox for the new gallery
    if (
      typeof lightbox !== 'undefined' &&
      activity.images &&
      activity.images.length > 0
    ) {
      lightbox.option({
        resizeDuration: 200,
        wrapAround: true,
        albumLabel: 'Bild %1 von %2',
      });
    }

    // Hide results and show detail view
    resultsContainer.classList.add('hidden');
    detailView.classList.remove('hidden');

    // Scroll to the top of the detail view
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  }

  /**
   * Aktualisiert die Sichtbarkeit der Tags in der Sidebar,
   * sodass nur Tags angezeigt werden, die mit den aktuell gefilterten Aktivitäten verbunden sind.
   */
  function updateConnectedTags() {
    // Wenn keine Aktivitäten gefiltert sind, alle Tags zeigen
    if (filteredActivities.length === 0 || selectedTags.length === 0) {
      const tagItems = tagsContainer.querySelectorAll('.tag-item');
      tagItems.forEach((item) => {
        item.style.display = 'flex';
      });
      return;
    }

    // Sammle alle Tags, die in den gefilterten Aktivitäten vorkommen
    const connectedTags = new Set();

    // Füge bereits ausgewählte Tags hinzu
    selectedTags.forEach((tag) => connectedTags.add(tag));

    // Füge Tags aus gefilterten Aktivitäten hinzu
    filteredActivities.forEach((activity) => {
      if (activity.tags) {
        activity.tags.forEach((tag) => connectedTags.add(tag));
      }
    });

    // Aktualisiere die Sichtbarkeit der Tags in der Sidebar
    const tagItems = tagsContainer.querySelectorAll('.tag-item');
    tagItems.forEach((item) => {
      const label = item.querySelector('label');
      const tagName = label.textContent;

      if (connectedTags.has(tagName)) {
        item.style.display = 'flex';
      } else {
        item.style.display = 'none';
      }
    });
  }
}); // Ende des DOMContentLoaded-Event-Listeners
