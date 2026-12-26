import { useEffect, useState } from 'react'
import { FinalCta } from '../components/landing/FinalCta'
import { Hero } from '../components/landing/Hero'
import { HowItWorks } from '../components/landing/HowItWorks'
import { PriceComparison } from '../components/landing/PriceComparison'
import { Reorders } from '../components/landing/Reorders'
import { SupplierNote } from '../components/landing/SupplierNote'
import { Trust } from '../components/landing/Trust'
import { PageLayout } from '../components/PageLayout'
import { quoteQuantity } from '../lib/pricing'
import { exampleOrder, exampleProduct, exampleQuantity } from '../mocks/exampleOrder'

export function LandingPage() {
  const [qty, setQty] = useState(exampleQuantity.initial)
  const quote = quoteQuantity({
    collectedQty: exampleOrder.collectedQty,
    yourQty: qty,
    minimumQty: exampleProduct.moq,
    retailPrice: exampleProduct.retailPrice,
    tiers: exampleProduct.tiers,
  })

  useEffect(() => {
    document.title = 'CargoPrener — Pool orders and reach wholesale prices'
  }, [])

  return (
    <PageLayout brandHeader>
      <Hero qty={qty} quote={quote} onQtyChange={setQty} />
      <PriceComparison qty={qty} quote={quote} />
      <HowItWorks />
      <Reorders />
      <Trust />
      <SupplierNote />
      <FinalCta />
    </PageLayout>
  )
}
