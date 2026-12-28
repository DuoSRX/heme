class Heme < Formula
  desc "Demand-driven streaming image engine and 15 built-in codecs in pure Blood"
  homepage "https://heme.cc/"
  version "0.6.0"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.6.0/heme-v0.6.0-macos-arm64.tar.gz"
      sha256 "ae5ae4cbbd1891f8dcaeaf7eb3e4460138ab6f6377c49af9ace44bdf45406095"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.6.0/heme-v0.6.0-linux-arm64.tar.gz"
      sha256 "edfc89e892dd3fe574941efdfb17affb121ccb36031df2b107b37acbfcfe70cb"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.6.0/heme-v0.6.0-linux-x86_64.tar.gz"
      sha256 "ab3d30a08c31bbc708171c2e40e5bf4232073c0f0ee70ebf06cc0322f193d308"
    end
  end

  def install
    bin.install "heme"
    doc.install "README.md", "CHANGELOG.md", "LICENSE"
  end

  test do
    assert_match "heme #{version}", shell_output("#{bin}/heme --version")
  end
end
