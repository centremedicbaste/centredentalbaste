---
layout: pages/_equipo.njk
permalink: /equipo/
# Página colectiva del equipo (10 personas: foto, nombre y cargo). Datos en
# src/_data/equipo.json (único origen) para que nombres, cargos, alt y schema
# no se desincronicen. Emite su propio BreadcrumbList (Inicio > Equipo).
breadcrumb_propio: true

metaTitle: "Equipo dental de Centre Dental Basté | Sant Boi"
metaDescription: "Conoce al equipo de Centre Dental Basté en Sant Boi: profesionales de ortodoncia, odontopediatría, prótesis, higiene y atención dental."
# Robots según el interruptor equipo.indexar: en false la página queda en
# noindex, fuera del sitemap y sin entrada en el menú hasta la validación.
eleventyComputed:
  metaRobots: "{% if equipo.indexar %}index, follow{% else %}noindex, nofollow{% endif %}"
---
