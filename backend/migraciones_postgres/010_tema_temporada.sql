-- Tema de temporada de la tienda (Navidad, y más adelante otros).
--
-- Un solo registro (id = 1) que el admin edita desde Configuración: qué tema está puesto, el
-- texto de la franja de arriba, si caen copos de nieve y hasta qué día dura (incluido). Pasada
-- esa fecha la tienda vuelve sola a su aspecto de siempre. Va en su propia tabla para que, si
-- esta migración aún no se aplicó, la tienda y el panel sigan funcionando sin tema.

CREATE TABLE tema_temporada (
    CONSTRAINT pk_tema_temporada PRIMARY KEY (id),
    CONSTRAINT ck_tema_temporada_unico CHECK (id = 1),
    CONSTRAINT ck_tema_temporada_tema CHECK (tema IN ('ninguno', 'navidad')),
    id integer NOT NULL DEFAULT 1,
    tema varchar(20) NOT NULL DEFAULT 'ninguno',
    franja varchar(160),
    nieve boolean NOT NULL DEFAULT true,
    hasta date,
    actualizado_en timestamp NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);
