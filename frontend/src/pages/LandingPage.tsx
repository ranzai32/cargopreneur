import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { FinalCta } from '../components/landing/FinalCta'
import { Hero } from '../components/landing/Hero'
import { HowItWorks } from '../components/landing/HowItWorks'
import { PriceComparison } from '../components/landing/PriceComparison'
import { Reorders } from '../components/landing/Reorders'
import { SupplierNote } from '../components/landing/SupplierNote'
import { Trust } from '../components/landing/Trust'
import { PageLayout } from '../components/PageLayout'
import { runsShop, useAppState } from '../lib/app-state'
import { quoteQuantity } from '../lib/pricing'
import { exampleOrder, exampleProduct, exampleQuantity } from '../mocks/exampleOrder'

export function LandingPage() {
  const { ready, user } = useAppState()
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

  if (!ready) return null
  if (runsShop(user)) return <Navigate to="/supplier" replace />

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
