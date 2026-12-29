# Tarification et planning

Mise en œuvre du cahier des charges de Maryline et Louis Courteille, « Module de Tarification et de Gestion de Planning »,
reçu le 29 décembre 2026. Les numéros (§) sont ceux de ce document.

**Rien n'est branché sur le site** : la grille actuelle (`server/src/pricing.js`) fixe toujours les prix et les contrats. Le
nouveau calcul attend les réponses aux questions plus bas.

## Avancement

| § | Demande | État |
| --- | --- | --- |
| 2.1, 2.2 | Trois saisons, deux prix par nuit | Calcul fait ; écran de réglage à faire |
| 2.3 | Options et frais | Existe déjà (Tarifs › Suppléments) ; chauffage 2 nuits à passer de 40 à 45 € |
| 3.1 à 3.5 | Arrondi, dégressivité, été, ponts, plus de 7 nuits, deux saisons | Calcul fait |
| 4 | Vacances scolaires, été, dérogations, long séjour | Règles faites ; dates des vacances, écran et formulaire de contact à brancher |
| 4 | Bloquer des dates | Existe déjà (Calendrier) |
| 5 | Promotions, modes 1 et 2 | Règles faites ; enregistrement et écran à faire |
| 6 | Tableau de bord unique, couleurs, « Créer une promo » | À faire ; le calendrier existe avec d'autres couleurs |
| 6 | Simulateur « Vue visiteur » avec la formule | Formule faite ; écran à faire |
| 7 | iCal dans les deux sens | Existe déjà (import toutes les 30 min, lien d'export) |
| 7 | Boutons année N, N+1, N+2 | À faire |

## Le code

| Fichier | Rôle |
| --- | --- |
| `shared/stay-pricing.json` | Les prix, pourcentages et durées, tous réglables |
| `server/src/stay-price.js` | Le prix d'un séjour et la formule écrite |
| `server/src/stay-rules.js` | Ce séjour peut-il être demandé en ligne ? |
| `server/src/promos.js` | La promotion qui s'applique, et sa fin automatique |
| `server/src/days.js` | Dates, Pâques, ponts |
| `server/test/stay.test.js` | Chaque exemple chiffré du cahier des charges (100 % de couverture exigée) |

Une période va du jour d'arrivée au jour de départ, exclu, avec de vraies dates (l'année comprise) et non plus « JJ/MM chaque
année ».

## Questions aux propriétaires

Le choix fait en attendant est dans la dernière colonne.

| | Question | En attendant |
| --- | --- | --- |
| 1 | **Noël et Nouvel An** : la semaine passe de 1 380 € aujourd'hui à 890 € avec le nouveau barème. Voulu ? | 890 € |
| 2 | **Été, 14 nuits et plus** : les 5 % s'ajoutent-ils aux 16,7 % ? Deux semaines : 2 799 € sans, 2 659 € avec | Sans |
| 3 | **1 nuit** : refusée en ligne, ou acceptée et facturée 2 nuits ? | Acceptée, facturée 2 nuits |
| 4 | **4 nuits sur un pont** : 708 € au barème, moins que les 3 nuits à 720 €. On garde 720 € au minimum ? | 720 € au minimum |
| 5 | **8 et 9 nuits** coûtent autant (1 370 €), puisqu'une nuit seule compte pour deux. Voulu ? | Oui |
| 6 | **15 à 20 nuits** : les 5 % s'appliquent aussi, ou seulement aux multiples de 7 ? | Dès 13 nuits |
| 7 | **10 nuits** : 1 497 € (un seul arrondi à la fin) ou 1 496 € (890 + 606) ? | 1 497 € |
| 8 | **Vacances scolaires** : la règle samedi-samedi vaut dès qu'**une** zone est en vacances ? Au printemps, cela couvre près d'un mois | Oui |
| 9 | **Long séjour** : à partir de combien de nuits passe-t-on au devis sur mesure ? | Plus de 28 nuits |
| 10 | **Promotion « du 1er au 7 janvier inclus »** : départ le 7 ou le 8 ? | Jour de départ demandé à la création |
| 11 | **Deux promotions** sur les mêmes dates : elles se cumulent ? | Non, la meilleure |
| 12 | **Jacuzzi et chauffage** : quel prix entre 3 et 6 nuits ? Le site a 155 € de jacuzzi pour 3 ou 4 nuits | Prix actuels du site |

## Ordre proposé pour la suite

1. Réponses aux questions 1 à 7, qui changent des prix.
2. Enregistrement en base et écran de réglage (prix, paliers, saisons et vacances par année N à N+2).
3. Simulateur « Vue visiteur », à faire valider par les propriétaires avant de remplacer la grille.
4. Branchement sur la page Tarifs, le formulaire de contact et le contrat.
5. Promotions, puis tableau de bord unique avec les couleurs demandées.
