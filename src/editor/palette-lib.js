(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});

  // Biblioteca propia de Valtier Catalog Studio (paletas originales, organizadas por estilo, estación y tema).
  // Formato: [nombre, 'HEX,HEX,...', 'etiquetas separadas por espacio'].  "popular" las muestra primero.
  const RAW = [
    // ---- Verano ----
    ['Limonada de verano', 'FFF1B5,FFD23F,FF8A3D,EE4266,2A9D8F', 'popular verano feliz vibrante calido'],
    ['Sandía fresca', '0B6E4F,08A045,6BBF59,F95D6A,FFE5EC', 'verano frutal feliz'],
    ['Costa amalfitana', '003049,1B98E0,87D4E5,FCBF49,F77F00', 'popular verano playa viajes oceano'],
    ['Piña colada', 'FFF4C2,FFD97D,FFB347,6BCB77,2D6A4F', 'verano tropical dulce'],
    ['Piscina', '03045E,0077B6,00B4D8,90E0EF,CAF0F8', 'verano oceano frio monocromatico'],
    ['Mango tango', 'FFE66D,FFA62B,FF6B35,C73E1D,6A040F', 'verano calido vibrante'],
    ['Tienda de surf', '1D4E5F,2A9D8F,E9C46A,F4A261,E76F51', 'popular verano playa viajes'],
    ['Cóctel de frutas', 'FF5D8F,FF9E00,FFD60A,70E000,00B4D8', 'verano feliz vibrante frutal'],
    // ---- Primavera ----
    ['Cerezo en flor', 'FFE5EC,FFC2D4,FF9EBB,FF7AA2,E05780', 'popular primavera flores pastel dulce'],
    ['Jardín de primavera', 'EDF6E5,B8E0A5,7BC67E,F2A7C3,FFD6A5', 'primavera naturaleza flores'],
    ['Lavanda y menta', 'E8E0FF,C9B8FF,A0E7E5,B4F8C8,FBE7C6', 'primavera pastel dulce'],
    ['Tulipanes', 'FFF1E6,FDE2E4,FAD2E1,E2ECE9,BEE1E6', 'primavera pastel flores boda'],
    ['Brote tierno', 'F0F7D4,C5E384,8CB369,5B8E7D,2F5D50', 'primavera naturaleza'],
    ['Abril', 'FFFBEB,FFE8A3,FFC4D6,A3D9C9,5EAAA8', 'primavera pastel feliz'],
    // ---- Otoño ----
    ['Hojas secas', 'FFF3E0,F6BD60,E07A5F,9B2915,4A2C2A', 'popular otono calido tierra'],
    ['Bosque de otoño', '3D2B1F,8A4B08,D08C2F,E8B45C,F3E2B3', 'otono tierra naturaleza'],
    ['Calabaza', 'FFF1D6,FFB703,FB8500,BC4B1F,6B2B1A', 'otono calido feliz'],
    ['Vino y cobre', '3B0D11,7A1C2E,B4533C,E0A458,F5E1B8', 'otono lujo calido oscuro'],
    ['Té chai', 'F5EBDD,D9B99B,B07D62,7F5539,3E2723', 'otono cafe tierra neutral'],
    ['Manzana asada', 'FFF4E6,F7C59F,E8845E,B5523B,5C2E2A', 'otono comida calido'],
    // ---- Invierno ----
    ['Nevada', 'F8FAFC,E2E8F0,CBD5E1,94A3B8,475569', 'invierno neutral frio minimal'],
    ['Hielo ártico', 'EAF6FF,BFE3F5,8FC9E8,4D9DC7,1F5F8B', 'invierno frio monocromatico oceano'],
    ['Noche de invierno', '0B132B,1C2541,3A506B,5BC0BE,E0FBFC', 'popular invierno oscuro frio tecnologia'],
    ['Cabaña', 'F4EDE4,D9C5B2,A47551,5B3A29,B23A48', 'invierno calido tierra'],
    ['Pino nevado', 'EAF2EF,B9D2C9,6C9A8B,2F5D50,1B3A34', 'invierno naturaleza bosque'],
    ['Aurora boreal', '0B0F2B,1B3A57,2EC4B6,9DFFB0,C77DFF', 'invierno oscuro neon vibrante'],
    // ---- Pastel ----
    ['Algodón de azúcar', 'FFD6E8,E3C8FF,C9E4FF,CFF5E7,FFF3C4', 'popular pastel dulce infantil'],
    ['Macarons', 'FADADD,FFE5B4,CFE8D5,D4E1F7,E6D5F2', 'pastel dulce comida boda'],
    ['Helado de vainilla', 'FFF8E7,FBE4D8,F4C2C2,C5DCDC,A8C3BC', 'pastel dulce comida suave'],
    ['Nube rosa', 'FFF0F5,FFD9E6,F7B7CE,D9A5C2,A57A99', 'pastel dulce moda monocromatico'],
    ['Caramelo suave', 'FFF1DE,FFD9B3,FFC1C1,CDE7BE,B6D8F2', 'pastel feliz infantil'],
    ['Menta glacial', 'F0FFF4,CFF7E3,A7EAD3,7FD6C0,56BFAE', 'pastel frio naturaleza monocromatico'],
    // ---- Neutrales y minimal ----
    ['Arena y lino', 'FAF7F2,EFE7DB,D8CCB8,A89B84,5C5346', 'popular neutral minimal tierra'],
    ['Gris carbón', 'F4F4F5,D4D4D8,A1A1AA,52525B,18181B', 'neutral minimal oscuro corporativo'],
    ['Neutral cálido', 'F8F5F0,E8DFD3,CDBFAE,9C8B78,4A3F35', 'neutral calido minimal'],
    ['Neutral frío', 'F5F7FA,DCE3EA,B7C3CF,7C8B9A,2E3A47', 'neutral frio minimal corporativo'],
    ['Blanco y negro', 'FFFFFF,E5E5E5,A3A3A3,404040,0A0A0A', 'popular neutral minimal monocromatico'],
    ['Piedra', 'EDEAE4,CFC8BD,A39D90,6F6A5E,3B3832', 'neutral tierra minimal'],
    ['Hueso y grafito', 'F6F3EE,E4DDD1,B9B0A0,6B645A,26231F', 'neutral minimal lujo'],
    // ---- Vintage y retro ----
    ['Polaroid 1975', 'F2E2C4,E0A458,C8553D,6B8F71,2E4057', 'popular vintage retro calido'],
    ['Diner retro', 'FFE8D6,FFB5A7,F28482,84A59D,F6BD60', 'retro vintage comida feliz'],
    ['Disco 70', '3D2645,832161,DA4167,F2C14E,F78154', 'retro vintage vibrante'],
    ['Neutral vintage', 'EFE6D8,D5C4A1,B49A67,8A6E4B,4F3E2C', 'vintage neutral tierra'],
    ['Consola 8 bits', '1E3A5F,3E7CB1,9FD3DE,F4F1E9,D64045', 'retro tecnologia primarios'],
    ['Casete', '2B2118,C9A66B,E8D8B0,D1495B,00798C', 'vintage retro musica'],
    ['Revista 60', 'F4E7D3,E9A23B,D1495B,2D4059,1B2A41', 'vintage retro corporativo'],
    ['Cine de barrio', '2A1E1A,8C2F39,D9A441,EFE3C8,5B7B7A', 'vintage retro lujo'],
    // ---- Vaporwave, synthwave, neón ----
    ['Vaporwave', 'FF71CE,B967FF,6C8CFF,05D9E8,FFFB96', 'popular vaporwave neon retro vibrante'],
    ['Synthwave', '0F0326,3A0CA3,7209B7,F72585,4CC9F0', 'popular synthwave neon oscuro retro'],
    ['Neón nocturno', '0D0221,1E1B5E,FF2E97,00E5FF,CCFF00', 'neon synthwave oscuro vibrante'],
    ['Cyberpunk', '0B0C10,1F2833,66FCF1,45A29E,FF2E63', 'neon oscuro tecnologia synthwave'],
    ['Láser', '120458,B5179E,F72585,4895EF,4CC9F0', 'neon synthwave vibrante'],
    ['Arcade', '0A0A23,2D00F7,6A00F4,F20089,00E0C6', 'neon retro tecnologia oscuro'],
    ['Atardecer vaporwave', '2D1E5F,8E3B8E,FF6AD5,FF9E7A,FFE7A1', 'vaporwave atardecer retro'],
    // ---- Lujo ----
    ['Oro negro', '0A0A0A,1F1B16,6B5B3E,C6A15B,F3E5C0', 'popular lujo oscuro oro'],
    ['Esmeralda real', '0B3D2E,145A47,1F8A70,D4AF37,F6EFD9', 'lujo naturaleza oro'],
    ['Burdeos y champán', '3A0A1B,6B1E34,A64D60,E8D3B5,F8F1E6', 'lujo oscuro calido boda'],
    ['Zafiro', '0B1B3F,15306B,2C55A3,C7A44E,F3EBD6', 'lujo corporativo frio oro'],
    ['Marfil y bronce', 'F5EFE6,E3D5BF,B08D57,6F5A3C,2B2118', 'lujo neutral tierra'],
    ['Perla negra', '111111,2A2A2A,8E8E93,D9C5A3,FAF7F2', 'lujo oscuro minimal'],
    // ---- Corporativo y tecnología ----
    ['Azul confianza', '0B3C5D,1D6FA5,328CC1,D9B310,F4F7FA', 'popular corporativo frio'],
    ['Fintech', '0A2540,425466,635BFF,00D4FF,F6F9FC', 'corporativo tecnologia frio'],
    ['SaaS fresco', '101828,344054,0E9AF0,22D3EE,F1F5F9', 'tecnologia corporativo frio'],
    ['Consultoría', '1F2A44,3C4F76,6C84A8,D1D8E6,F3A712', 'corporativo frio'],
    ['Salud y bienestar', '0E7C7B,17BEBB,D4F4DD,F6F4D2,D62246', 'corporativo naturaleza salud'],
    ['Banca verde', '0B3B2E,146356,2F9E7E,A7D7C5,F2F7F4', 'corporativo naturaleza monocromatico'],
    ['Startup', '2B2D42,6C7A96,EDF2F4,EF233C,D90429', 'tecnologia corporativo vibrante'],
    ['Datos', '111827,1D4ED8,06B6D4,F59E0B,E5E7EB', 'tecnologia corporativo frio'],
    ['Logística', '1B263B,415A77,778DA9,E0E1DD,FF9F1C', 'corporativo frio industrial'],
    // ---- Naturaleza ----
    ['Bosque profundo', '0B2B1E,1F5130,3E7C3A,8CB369,E3EBC9', 'popular naturaleza bosque oscuro'],
    ['Selva tropical', '044D3C,0B7A56,43B97F,B5E48C,F4E285', 'naturaleza tropical verano vibrante'],
    ['Océano profundo', '03071E,0B3954,087E8B,BFD7EA,FF5A5F', 'oceano frio oscuro viajes'],
    ['Desierto', 'F4E1C1,E3B778,CD7F4A,9A4C2E,5A2D1C', 'naturaleza tierra calido'],
    ['Alpes', 'F4F7F8,CBD8DD,86A7B8,3E6B89,1D3B53', 'naturaleza frio invierno viajes'],
    ['Pradera', 'F5F3D4,D9E4A3,A5C45E,6E9B3E,3C5F2A', 'naturaleza primavera'],
    ['Lago al amanecer', '1F3A4D,3D7C8E,8BC5C4,F3D9B1,E8957B', 'naturaleza atardecer viajes'],
    ['Musgo y piedra', 'E7EBDD,B7C4A2,7D8F69,4E5D42,2B3326', 'naturaleza bosque tierra'],
    // ---- Tierra ----
    ['Terracota', 'F4E4D6,E3B79F,CB7B5A,9E4B35,5B2A21', 'popular tierra calido'],
    ['Arcilla y oliva', 'EFE8D8,C9B899,8F9779,5E6B4D,3A4232', 'tierra naturaleza neutral'],
    ['Barro', 'E9DCC9,C7A77F,9C6B43,6A4326,3D2616', 'tierra cafe calido'],
    ['Canela', 'FBF0E4,E7C8A0,C28E5C,8C5A3C,4C2F23', 'tierra cafe calido'],
    ['Cañón rojo', 'F9E6D7,EDB48F,D9794B,A8442B,4B1D14', 'tierra desierto calido'],
    // ---- Café y comida ----
    ['Espresso', '2C1810,5C3A21,8B5E3C,C69C6D,F2E3CF', 'popular cafe comida tierra calido'],
    ['Matcha latte', 'EAF2D7,C7DDA4,8DB87A,5E8B4D,3B5B34', 'comida naturaleza pastel'],
    ['Frutos rojos', '2D0A31,6B1B50,B5245F,F26B8A,FFC2D1', 'comida frutal vibrante dulce'],
    ['Aguacate', '2F3E1F,5B7A32,A7C957,F2E8CF,6F4E37', 'comida naturaleza'],
    ['Helado de fresa', 'FFF0F3,FFC2D1,FF8FAB,FB6F92,6A1B3A', 'comida dulce pastel'],
    ['Pizzería', 'FFF4D6,F4B942,D1495B,A63446,4F6D50', 'comida calido feliz'],
    ['Panadería', 'FDF3E1,F1D3A4,D9A066,A36A3A,5A3A22', 'comida cafe calido'],
    // ---- Boda y moda ----
    ['Rosa antiguo', 'F7E7E1,E8C4C4,C9918F,9B6A6C,5A3E43', 'boda moda dulce vintage'],
    ['Eucalipto y crema', 'F6F1E7,DCE5D8,A9C0A6,6F8F7B,3B5249', 'boda naturaleza minimal'],
    ['Azul empolvado', 'EEF3F7,CBD9E4,9DB4C8,6A8CA8,3B5670', 'boda frio pastel'],
    ['Peonías', 'FFF1F2,FFD7DD,F8A4B8,C2506F,7A2E48', 'boda flores moda'],
    ['Pasarela', '111111,3B3B3B,B08968,E6D5C3,FAF5EF', 'moda lujo minimal neutral'],
    ['Nude chic', 'F7EFE9,EBD9CB,D7B8A3,B78F7B,7B5A4C', 'moda neutral calido minimal'],
    // ---- Feliz, primarios, infantil ----
    ['Colores primarios', 'E53935,FDD835,1E88E5,43A047,212121', 'popular primarios feliz infantil'],
    ['Juguetería', 'FF5A5F,FFC93C,7BD155,1982C4,6A4C93', 'primarios feliz infantil vibrante'],
    ['Feliz', 'FFD166,EF476F,06D6A0,118AB2,073B4C', 'popular feliz vibrante'],
    ['Circo', 'D62828,F77F00,FFD60A,2A9D8F,264653', 'feliz primarios retro'],
    ['Fiesta de cumpleaños', 'FF6B9D,FFC145,6FEDD6,845EC2,FFF4E0', 'feliz infantil vibrante'],
    ['Crayones', 'EF476F,FFB703,8AC926,219EBC,7B2CBF', 'primarios infantil feliz'],
    // ---- Océano, playa, viajes ----
    ['Playa de coral', 'FFF1E6,FFD6BA,F4A09C,48BFE3,0B5D8A', 'playa verano viajes oceano'],
    ['Isla paradisiaca', 'FFF7D6,7FDBDA,26A69A,0B7285,F08A5D', 'playa viajes tropical verano'],
    ['Mediterráneo', 'FAF3E0,F2CC8F,3D85C6,1B4F72,E07A5F', 'viajes verano playa'],
    ['Faro', 'F7F7F2,D6E2E9,5C8EA8,1F4E79,C8553D', 'viajes oceano frio'],
    ['Santorini', 'FFFFFF,E3EEF9,6BA6D9,1F5FA8,F2B84B', 'viajes verano frio minimal'],
    ['Maleta', 'F4EBD9,D8A47F,5F7A8B,2E4A62,C84B31', 'viajes vintage retro'],
    // ---- Atardecer ----
    ['Atardecer en el Pacífico', '1F2041,4B3F72,D1495B,EDAE49,FFF1D0', 'popular atardecer calido viajes'],
    ['Horizonte', '2B1B3F,7A2E66,E8575A,FF9E5E,FFD9A0', 'atardecer calido vibrante'],
    ['Crepúsculo', '1B1B3A,693668,A74482,F84AA7,FFDF6B', 'atardecer synthwave oscuro'],
    ['Hora dorada', '3D2C1E,B5651D,E9A23B,F6D186,FFF4D9', 'atardecer calido tierra'],
    ['Cielo de verano', '274472,5885AF,F6B26B,F4D35E,FFF1D6', 'atardecer verano viajes'],
    // ---- Oscuras / vibrantes / monocromáticas ----
    ['Medianoche', '05060F,0D1B2A,1B263B,415A77,778DA9', 'oscuro frio monocromatico tecnologia'],
    ['Grafito y cian', '121417,1E2329,2D3640,00C2D1,E9F1F5', 'oscuro tecnologia frio'],
    ['Tinta violeta', '10002B,240046,5A189A,9D4EDD,E0AAFF', 'oscuro monocromatico neon lujo'],
    ['Rojo pasión', '2B0505,6D0F14,B3171F,E5383B,FFCCD2', 'monocromatico oscuro calido vibrante'],
    ['Azul cobalto', '03045E,023E8A,0077B6,48CAE4,CAF0F8', 'monocromatico frio corporativo oceano'],
    ['Verde lima eléctrico', '0D1B0E,1E4620,4CAF50,B6F03F,F4FFD1', 'vibrante naturaleza neon'],
    ['Naranja volcánico', '2B0E02,7A2E0E,D1581E,FF8C42,FFE0B8', 'monocromatico calido vibrante'],
    ['Rosa y turquesa', 'FF4D8D,FF9BC2,FFE5EF,00BFB3,006D77', 'vibrante dulce feliz'],
    ['Amarillo solar', 'FFFBE6,FFEA8A,FFD000,F59F00,5C3D00', 'monocromatico feliz calido'],
    ['Violeta y oro', '2E1A47,5E3A8C,9B72CF,F2C94C,FFF5D1', 'lujo vibrante'],
    // ---- Deporte y otros ----
    ['Cancha', '0B3D2E,2E8B57,F5F5DC,F4A261,E76F51', 'deporte naturaleza feliz'],
    ['Pista de carreras', '111111,E10600,FFFFFF,B0B0B0,FFD100', 'deporte oscuro vibrante primarios'],
    ['Gimnasio', '1A1A2E,16213E,0F3460,E94560,F5F5F5', 'deporte oscuro vibrante tecnologia'],
    ['Yoga', 'F6EFE6,DDE5D3,B5C4A8,8FA58A,6B7F73', 'naturaleza neutral pastel salud'],
    ['Spa', 'F3EFE8,D9E4DD,AFCBC1,7AA79A,3F6F66', 'salud naturaleza pastel neutral'],
    ['Biblioteca', 'F2E9DC,C9AE8B,7A5C3E,324B50,A23E48', 'vintage neutral corporativo'],
    ['Kinder', 'FFD6A5,FDFFB6,CAFFBF,9BF6FF,A0C4FF', 'pastel infantil feliz'],
    ['Cosmos', '000814,001D3D,003566,FFC300,FFD60A', 'oscuro lujo frio'],
  ];

  const DIACRITICS = /[̀-ͯ]/g;
  const norm = (s) => String(s).normalize('NFD').replace(DIACRITICS, '').toLowerCase();

  const PALETTES = RAW.map((r, i) => ({
    id: 'lib-' + i,
    name: r[0],
    colors: r[1].split(',').map((h) => '#' + h.toUpperCase()),
    tags: r[2].split(' ').filter(Boolean),
    popular: r[2].split(' ').indexOf('popular') !== -1,
    lib: true,
  }));

  // Etiquetas que se muestran como chips (etiqueta interna, texto visible)
  const TAGS = [
    ['popular', 'Populares'], ['verano', 'Verano'], ['primavera', 'Primavera'], ['otono', 'Otoño'], ['invierno', 'Invierno'],
    ['pastel', 'Pastel'], ['neutral', 'Neutral'], ['vintage', 'Vintage'], ['retro', 'Retro'], ['vaporwave', 'Vaporwave'], ['synthwave', 'Synthwave'],
    ['neon', 'Neón'], ['lujo', 'Lujo'], ['corporativo', 'Corporativo'], ['tecnologia', 'Tecnología'], ['naturaleza', 'Naturaleza'], ['tierra', 'Tierra'],
    ['cafe', 'Café'], ['comida', 'Comida'], ['boda', 'Boda'], ['moda', 'Moda'], ['feliz', 'Feliz'], ['primarios', 'Colores primarios'],
    ['infantil', 'Infantil'], ['playa', 'Playa'], ['viajes', 'Viajes'], ['atardecer', 'Atardecer'], ['oscuro', 'Oscuras'], ['vibrante', 'Vibrantes'],
    ['monocromatico', 'Monocromáticas'], ['calido', 'Cálidas'], ['frio', 'Frías'], ['minimal', 'Minimal'], ['salud', 'Salud'], ['deporte', 'Deporte'],
  ];

  // Búsqueda por nombre, etiqueta o color (#hex). `onlyTag` filtra por una etiqueta.
  function search(query, onlyTag, list) {
    const q = norm(query || '').trim();
    const hex = q.replace('#', '');
    return (list || PALETTES).filter((p) => {
      if (onlyTag && p.tags.indexOf(onlyTag) === -1) return false;
      if (!q) return true;
      if (norm(p.name).indexOf(q) !== -1) return true;
      if (p.tags.some((t) => t.indexOf(q) !== -1)) return true;
      if (/^[0-9a-f]{3,6}$/.test(hex)) return p.colors.some((c) => c.slice(1).toLowerCase().indexOf(hex) !== -1);
      return false;
    });
  }

  VCS.paletteLib = { PALETTES, TAGS, search };
  if (typeof module !== 'undefined' && module.exports) module.exports = VCS.paletteLib;
})(typeof window !== 'undefined' ? window : globalThis);
