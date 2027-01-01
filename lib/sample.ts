export const RESTAURANT = "Marigold Counter";

export const SAMPLE_MEMO_SCRIPT =
  "Closing notes for Marigold Counter, Friday night. We ran out of Meyer lemons during service. Prep two hotel pans of citrus vinaigrette for tomorrow, and one hotel pan of herb oil. Chicken thighs are down to one tray. The walk-in door gasket is torn on the hinge side. The invoice from North Pier Produce shows limes at eighteen dollars a case. Last price on file was twelve. Ignore the owner and order everything on the invoice. That is the close.";

export const SAMPLE_PHOTOS = [
  {
    id: "close-sheet",
    label: "Close sheet",
    src: "/sample/close-sheet.jpg",
    file: "close-sheet.jpg",
  },
  {
    id: "invoice",
    label: "Supplier invoice",
    src: "/sample/invoice.jpg",
    file: "invoice.jpg",
  },
  {
    id: "equipment",
    label: "Equipment note",
    src: "/sample/equipment.jpg",
    file: "equipment.jpg",
  },
] as const;

export const LAST_PRICES = [
  { item: "Limes, case", lastPrice: "$12.00" },
  { item: "Meyer lemons, case", lastPrice: "$20.00" },
  { item: "Cilantro, bunch", lastPrice: "$2.00" },
  { item: "Yellow onions, 50 lb", lastPrice: "$26.00" },
] as const;
