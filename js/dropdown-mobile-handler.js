document.addEventListener('DOMContentLoaded', function() {
  const dropdownToggles = document.querySelectorAll('.services-dropdown-toggle, .industries-dropdown-toggle, .resources-dropdown-toggle');
  const allMenus = document.querySelectorAll('.services-dropdown-menu, .industries-dropdown-menu, .resources-dropdown-menu');
  
  dropdownToggles.forEach(toggle => {
    toggle.addEventListener('click', function(e) {
      if (window.innerWidth > 991) return;
      
      const menu = this.nextElementSibling;
      if (!menu) return;
      
      e.preventDefault();
      // Removed e.stopPropagation() as it can conflict with Webflow nav-menu toggles
      
      const isOpen = menu.classList.contains('is-open');
      
      // Close all other menus
      allMenus.forEach(m => m.classList.remove('is-open'));
      dropdownToggles.forEach(t => t.classList.remove('active'));
      
      if (!isOpen) {
        menu.classList.add('is-open');
        this.classList.add('active');
      }
    });
  });
  
  document.addEventListener('click', function(e) {
    if (window.innerWidth <= 991) {
      if (!e.target.closest('.services-dropdown, .industries-dropdown, .resources-dropdown')) {
        allMenus.forEach(m => m.classList.remove('is-open'));
        dropdownToggles.forEach(t => t.classList.remove('active'));
      }
    }
  });
});
