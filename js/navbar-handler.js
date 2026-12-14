document.addEventListener('DOMContentLoaded', function() {
  const dropdownWrappers = document.querySelectorAll('.dropdown-wrapper');
  const megaMenus = document.querySelectorAll('.mega-menu');
  const pageDimmer = document.getElementById('page-dimmer');
  const menuToggle = document.getElementById('menu-toggle');
  const navMenu = document.getElementById('nav-menu');
  const body = document.body;

  let activeMenu = null;
  let timeoutId = null;
  let hoverTimeout = null;

  // Desktop Hover Logic
  if (window.innerWidth > 991) {
    dropdownWrappers.forEach(wrapper => {
      const dropdownType = wrapper.getAttribute('data-dropdown');
      const targetMega = document.getElementById(`mega-${dropdownType}`);

      wrapper.addEventListener('mouseenter', () => {
        clearTimeout(timeoutId);
        clearTimeout(hoverTimeout);
        hoverTimeout = setTimeout(() => {
          if (targetMega) showMenu(targetMega);
        }, 60); // Small delay to prevent accidental triggers
      });

      wrapper.addEventListener('mouseleave', () => {
        clearTimeout(hoverTimeout);
        timeoutId = setTimeout(() => {
          hideAllMenus();
        }, 150);
      });
    });

    megaMenus.forEach(menu => {
      menu.addEventListener('mouseenter', () => {
        clearTimeout(timeoutId);
      });

      menu.addEventListener('mouseleave', () => {
        timeoutId = setTimeout(() => {
          hideAllMenus();
        }, 150);
      });
    });
  }

  function showMenu(menu) {
    if (activeMenu && activeMenu !== menu) {
      activeMenu.classList.remove('is-active');
    }
    requestAnimationFrame(() => {
      menu.classList.add('is-active');
      pageDimmer.classList.add('is-active');
      activeMenu = menu;
    });
  }

  function hideAllMenus() {
    requestAnimationFrame(() => {
      megaMenus.forEach(menu => menu.classList.remove('is-active'));
      pageDimmer.classList.remove('is-active');
      activeMenu = null;
    });
  }

  // Mobile Toggle Logic
  if (menuToggle) {
    menuToggle.addEventListener('click', () => {
      const isActive = navMenu.classList.contains('is-active');
      
      if (isActive) {
        navMenu.classList.remove('is-active');
        menuToggle.classList.remove('is-active');
        pageDimmer.classList.remove('is-active');
        body.style.overflow = '';
      } else {
        navMenu.classList.add('is-active');
        menuToggle.classList.add('is-active');
        pageDimmer.classList.add('is-active');
        body.style.overflow = 'hidden';
      }
    });
  }

  // Mobile Submenu Accordion
  const mobileToggles = document.querySelectorAll('.nav_menu .dropdown-toggle');
  mobileToggles.forEach(toggle => {
    toggle.addEventListener('click', (e) => {
      if (window.innerWidth <= 991) {
        e.preventDefault();
        const submenu = toggle.nextElementSibling;
        const isActive = submenu.classList.contains('is-active');
        
        // Close other submenus
        document.querySelectorAll('.mobile-submenu').forEach(s => s.classList.remove('is-active'));
        document.querySelectorAll('.nav_menu .dropdown-toggle').forEach(t => t.classList.remove('active'));

        if (!isActive) {
          submenu.classList.add('is-active');
          toggle.classList.add('active');
        }
      }
    });
  });

  // Close menu on dimmer click
  if (pageDimmer) pageDimmer.addEventListener('click', () => {
    hideAllMenus();
    if (navMenu.classList.contains('is-active')) {
      navMenu.classList.remove('is-active');
      menuToggle.classList.remove('is-active');
      body.style.overflow = '';
    }
  });
});
