export type LegalSection = { title: string; content: string };

export type LegalDocument = {
  title: string;
  intro: string;
  sections: LegalSection[];
};

export const TERMS_DOCUMENT: LegalDocument = {
  title: "Conditions d'utilisation",
  intro: "Règles et informations légales régissant l'utilisation d'Ilicoo.",
  sections: [
    {
      title: "Objet",
      content:
        "Les présentes conditions générales d'utilisation (CGU) régissent l'utilisation de l'application Ilicoo, service de covoiturage mettant en relation conducteurs et passagers.",
    },
    {
      title: "Acceptation",
      content:
        "En créant un compte et en utilisant Ilicoo, vous acceptez sans réserve les présentes CGU. Si vous n'acceptez pas ces conditions, vous ne devez pas utiliser l'application.",
    },
    {
      title: "Utilisation du service",
      content:
        "Ilicoo est une plateforme de mise en relation. Les conducteurs s'engagent à respecter le code de la route et à disposer des documents requis (permis, assurance). Les passagers s'engagent à respecter les règles de civilité et de sécurité.",
    },
    {
      title: "Réservations et annulations",
      content:
        "Les réservations sont confirmées une fois acceptées par le conducteur. Les annulations sont soumises aux règles définies dans l'application. En cas de non-respect répété, le compte peut être suspendu.",
    },
    {
      title: "Responsabilité",
      content:
        "Ilicoo n'est pas partie prenante des trajets. La responsabilité des conducteurs et passagers reste engagée dans le cadre de leurs obligations légales. Ilicoo ne peut être tenu responsable des dommages survenus pendant un trajet.",
    },
    {
      title: "Modifications",
      content:
        "Ilicoo se réserve le droit de modifier les présentes CGU. Les utilisateurs seront informés des changements importants. La poursuite de l'utilisation après modification vaut acceptation.",
    },
  ],
};

export const PRIVACY_DOCUMENT: LegalDocument = {
  title: "Confidentialité",
  intro: "Politique de confidentialité et protection de vos données personnelles.",
  sections: [
    {
      title: "Collecte des données",
      content:
        "Ilicoo collecte les informations nécessaires au bon fonctionnement du service : nom, email, numéro de téléphone, données de localisation pour les trajets, et informations relatives aux véhicules. Ces données sont utilisées uniquement dans le cadre du service de covoiturage.",
    },
    {
      title: "Utilisation des données",
      content:
        "Vos données personnelles servent à gérer votre compte, à mettre en relation conducteurs et passagers, à traiter les réservations et les paiements, et à vous envoyer des notifications utiles (confirmations, rappels de trajet).",
    },
    {
      title: "Partage des données",
      content:
        "Nous ne vendons pas vos données. Les informations de contact (nom, téléphone) sont partagées uniquement avec les utilisateurs avec lesquels vous partagez un trajet, afin de faciliter la coordination.",
    },
    {
      title: "Sécurité",
      content:
        "Nous mettons en œuvre des mesures techniques et organisationnelles pour protéger vos données contre tout accès non autorisé, perte ou altération.",
    },
    {
      title: "Vos droits",
      content:
        "Conformément au RGPD, vous disposez d'un droit d'accès, de rectification, de suppression et de portabilité de vos données. Vous pouvez exercer ces droits en nous contactant à privacy@ilicoo.com.",
    },
  ],
};
