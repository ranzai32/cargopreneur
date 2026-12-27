export const contactEmail = 'daniyarmunsyzbaev@gmail.com'

export const supplierContactLink = `mailto:${contactEmail}?subject=${encodeURIComponent('Supplier account request')}`

export function phoneLink(phone: string) {
  return `tel:${phone.replace(/[^+\d]/g, '')}`
}
