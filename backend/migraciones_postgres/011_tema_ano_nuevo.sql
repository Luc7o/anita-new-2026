-- Tema de temporada «Año Nuevo» (Medianoche dorada con confeti), además de Navidad.
--
-- Solo amplía la lista de temas permitidos de tema_temporada (migración 010). La columna
-- «nieve» sigue siendo el interruptor del efecto que cae: copos en Navidad, confeti en Año Nuevo.

ALTER TABLE tema_temporada DROP CONSTRAINT ck_tema_temporada_tema;
ALTER TABLE tema_temporada
    ADD CONSTRAINT ck_tema_temporada_tema CHECK (tema IN ('ninguno', 'navidad', 'ano_nuevo'));
