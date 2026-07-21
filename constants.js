const COMPANIES = [
  'Indian Oil (IOCL)',
  'Bharat Petroleum (BPCL)',
  'Hindustan Petroleum (HPCL)',
  'Reliance / Jio-bp',
  'Nayara Energy',
  'Shell',
  'Other',
];

const COMPLAINT_TYPES = {
  suspected_adulteration: 'Suspected adulteration (allegation)',
  mileage_drop: 'Mileage drop after E20',
  engine_issue: 'Engine / vehicle issue',
  short_fuelling: 'Short fuelling (less quantity)',
  quality_doubt: 'Fuel quality doubt',
  other: 'Other',
};

const FUEL_TYPES = [
  'E20 Petrol (Regular)',
  'Premium Petrol (XP95 / Speed / Power)',
  'E100 / Ethanol blend (other)',
  'Diesel',
  'Not sure',
];

const OBSERVATIONS = [
  'Mileage dropped after filling here',
  'Engine knocking / jerking / misfiring',
  'Vehicle hard to start or stopped',
  'Fuel smelled unusual',
  'Fuel looked dirty / discoloured',
  'Pump refused density / quality check',
  'Got less fuel than billed',
  'Meter reading looked tampered',
  'Other',
];

const VEHICLE_TYPES = [
  'Bike / Scooter',
  'Car',
  'Auto / Three-wheeler',
  'Commercial vehicle',
  'Other',
];

const MILEAGE_DROPS = [
  'No drop noticed',
  'Slight drop (up to 10%)',
  'Noticeable drop (10–25%)',
  'Severe drop (more than 25%)',
];

const STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
  'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim',
  'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand',
  'West Bengal', 'Andaman & Nicobar Islands', 'Chandigarh',
  'Dadra & Nagar Haveli and Daman & Diu', 'Delhi', 'Jammu & Kashmir',
  'Ladakh', 'Lakshadweep', 'Puducherry',
];

module.exports = { COMPANIES, COMPLAINT_TYPES, FUEL_TYPES, STATES, OBSERVATIONS, VEHICLE_TYPES, MILEAGE_DROPS };
