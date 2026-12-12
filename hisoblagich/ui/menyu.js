// Mobil menyu (hamburger) hisoblagich sahifalarida. Bosh sahifadagi script.js bu yerda yuklanmaydi.
const navbar = document.getElementById('navbar');
const menu = document.getElementById('nav-menu');
const button = document.getElementById('hamburger');
if (navbar && menu && button) {
  const close = () => { menu.classList.remove('open'); button.setAttribute('aria-expanded', 'false'); };
  button.addEventListener('click', () => button.setAttribute('aria-expanded', String(menu.classList.toggle('open'))));
  menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', close));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  document.addEventListener('click', (e) => { if (!navbar.contains(e.target)) close(); });
}
