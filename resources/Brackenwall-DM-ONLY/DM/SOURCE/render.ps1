param([string]$Manifest)
Add-Type -AssemblyName System.Drawing
$items = Get-Content -LiteralPath $Manifest -Raw | ConvertFrom-Json
foreach ($item in $items) {
  $bmp = [System.Drawing.Bitmap]::new(2160,1944)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  if ($item.transparent) { $g.Clear([System.Drawing.Color]::Transparent) } else { $g.Clear([System.Drawing.Color]::White) }
  $g.ScaleTransform(1.8,1.8)
  foreach ($p in $item.shapes) {
    $pen = $null; $brush = $null
    if ($p.stroke -and $p.stroke -ne 'none') { $pen = [System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml($p.stroke),[single]$p.sw); if ($p.dash) { $pen.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash } }
    if ($p.fill -and $p.fill -ne 'none') { $brush = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml($p.fill)) }
    switch ($p.type) {
      'rect' { if($brush){$g.FillRectangle($brush,[single]$p.x,[single]$p.y,[single]$p.w,[single]$p.h)};if($pen){$g.DrawRectangle($pen,[single]$p.x,[single]$p.y,[single]$p.w,[single]$p.h)} }
      'line' { $g.DrawLine($pen,[single]$p.x,[single]$p.y,[single]$p.x2,[single]$p.y2) }
      'ellipse' { if($brush){$g.FillEllipse($brush,[single]$p.x,[single]$p.y,[single]$p.w,[single]$p.h)};if($pen){$g.DrawEllipse($pen,[single]$p.x,[single]$p.y,[single]$p.w,[single]$p.h)} }
      'poly' { $pts = [System.Drawing.PointF[]]@($p.points | ForEach-Object { [System.Drawing.PointF]::new([single]$_[0],[single]$_[1]) }); if($brush){$g.FillPolygon($brush,$pts)};if($pen){$g.DrawPolygon($pen,$pts)} }
      'text' { $style = if($p.bold){[System.Drawing.FontStyle]::Bold}else{[System.Drawing.FontStyle]::Regular};$font=[System.Drawing.Font]::new('Arial',[single]$p.size,$style,[System.Drawing.GraphicsUnit]::Pixel);$fmt=[System.Drawing.StringFormat]::new();if($p.anchor -eq 'middle'){$fmt.Alignment=[System.Drawing.StringAlignment]::Center};if($p.anchor -eq 'end'){$fmt.Alignment=[System.Drawing.StringAlignment]::Far};$g.DrawString([string]$p.text,$font,$brush,[single]$p.x,([single]$p.y-[single]$p.size),$fmt);$font.Dispose();$fmt.Dispose() }
    }
    if($pen){$pen.Dispose()};if($brush){$brush.Dispose()}
  }
  $bmp.Save($item.png,[System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose();$bmp.Dispose()
}
Write-Output "Rendered $($items.Count) PNGs at 2160 x 1944"
